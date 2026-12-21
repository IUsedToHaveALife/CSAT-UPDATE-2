BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF (SELECT max(version) FROM csat_internal.schema_migrations) IS DISTINCT FROM '20261130_45' THEN
  RAISE EXCEPTION 'Migration 46 requires migration 45';
 END IF;
END $$;

-- No rows means unclassified. Keep the existing ordered, distinct OJ request IDs.
CREATE TABLE csat_internal.oj_contest_groups (
 session_id uuid NOT NULL REFERENCES public.oj_session_contests ON DELETE CASCADE,
 contest_id bigint NOT NULL CHECK (contest_id BETWEEN 1 AND 9007199254740991),
 category text NOT NULL CHECK (category IN ('classwork','homework','other')),
 PRIMARY KEY (session_id,contest_id,category)
);
REVOKE ALL ON csat_internal.oj_contest_groups FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER audit_write AFTER INSERT OR DELETE ON csat_internal.oj_contest_groups
 FOR EACH ROW EXECUTE FUNCTION csat_internal.audit_business_write('session_id');

-- Old clients still call oj_save_local_mapping. Keep labels for surviving IDs.
CREATE FUNCTION csat_internal.oj_prune_groups() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 DELETE FROM csat_internal.oj_contest_groups WHERE session_id=NEW.session_id AND contest_id<>ALL(NEW.contest_ids);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.oj_prune_groups() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER prune_groups AFTER UPDATE OF contest_ids ON public.oj_session_contests
 FOR EACH ROW EXECUTE FUNCTION csat_internal.oj_prune_groups();

CREATE FUNCTION csat_internal.oj_groups(sid uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('contest_id',contest_id,'category',category)
   ORDER BY category,contest_id),'[]'::jsonb) FROM csat_internal.oj_contest_groups WHERE session_id=sid;
$$;
REVOKE ALL ON FUNCTION csat_internal.oj_groups(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.oj_save_session_groups(p_id uuid,p_values bigint[],p_revision integer,p_groups jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- Same lock, class check and revision as all earlier clients. Any later error rolls back both writes.
 PERFORM public.oj_save_local_mapping('session',p_id,p_values,p_revision);
 IF jsonb_typeof(p_groups) IS DISTINCT FROM 'array' OR jsonb_array_length(p_groups)>60
    OR coalesce(array_ndims(p_values),1)<>1 OR EXISTS(SELECT FROM unnest(p_values) v WHERE v>9007199254740991)
 THEN RAISE EXCEPTION 'Danh sách nhóm không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT FROM jsonb_array_elements(p_groups) g
   WHERE jsonb_typeof(g->'contest_id') IS DISTINCT FROM 'number' OR (g->>'contest_id') !~ '^[1-9][0-9]{0,15}$'
      OR NOT ((g->>'contest_id')::bigint=ANY(p_values)) OR coalesce(g->>'category','') NOT IN ('classwork','homework','other'))
    OR EXISTS(SELECT FROM jsonb_array_elements(p_groups) g GROUP BY g->>'contest_id',g->>'category' HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Contest không hợp lệ hoặc bị lặp trong nhóm.' USING ERRCODE='22023'; END IF;
 DELETE FROM csat_internal.oj_contest_groups g WHERE g.session_id=p_id
  AND NOT p_groups @> jsonb_build_array(jsonb_build_object('contest_id',g.contest_id,'category',g.category));
 INSERT INTO csat_internal.oj_contest_groups(session_id,contest_id,category)
 SELECT p_id,contest_id,category FROM jsonb_to_recordset(p_groups) AS g(contest_id bigint,category text)
 ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.oj_save_session_groups(uuid,bigint[],integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.oj_save_session_groups(uuid,bigint[],integer,jsonb) TO authenticated;

-- Extend both authorized snapshots, never expose a separate read by arbitrary session ID.
CREATE OR REPLACE FUNCTION public.oj_grants_workspace(p_class uuid DEFAULT NULL,p_search text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE adm boolean:=public.is_admin(); BEGIN
 IF auth.uid() IS NULL OR (NOT adm AND public.current_tutor_id() IS NULL) THEN RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501'; END IF;
 IF p_class IS NOT NULL AND NOT adm AND NOT public.is_current_class_tutor(p_class) THEN RAISE EXCEPTION 'Không có quyền lớp.' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classes',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT c.class_id,c.name,m.organization_id,coalesce(m.revision,0) revision FROM public.classes c LEFT JOIN public.oj_class_organizations m USING(class_id) WHERE adm OR public.is_current_class_tutor(c.class_id) ORDER BY c.name LIMIT 200)x),'[]'::jsonb),
 'students',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT s.student_id,s.name,m.profile_id,m.username,m.state,coalesce(m.revision,0) revision,
 (SELECT request_id FROM public.oj_connection_operations o WHERE o.student_id=s.student_id AND o.state='pending') pending_request
 FROM public.students s LEFT JOIN public.student_oj_accounts m USING(student_id) WHERE s.is_deleted IS NOT TRUE AND s.name ILIKE '%'||left(coalesce(p_search,''),80)||'%'
 AND (p_class IS NULL AND adm OR EXISTS(SELECT 1 FROM public.class_students cs WHERE cs.student_id=s.student_id AND cs.class_id=p_class AND cs.status='active')) ORDER BY s.name LIMIT 100)x),'[]'::jsonb),
 'sessions',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT s.session_id,s.date,s.start_time,csat_internal.oj_groups(s.session_id) contest_groups,coalesce(m.contest_ids,'{}') contest_ids,coalesce(m.revision,0) revision FROM public.sessions s LEFT JOIN public.oj_session_contests m USING(session_id) WHERE s.class_id=p_class ORDER BY s.date DESC,s.start_time DESC LIMIT 100)x),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION csat_internal.oj_account_context(p_student uuid,p_session uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE mapping public.student_oj_accounts; roster jsonb; total integer; contest public.oj_session_contests; allowed boolean;
BEGIN
 allowed:=public.is_admin() OR ((public.parent_access()->>'state')='active' AND public.parent_access()->>'student_id'=p_student::text)
 OR EXISTS(SELECT 1 FROM public.class_students cs WHERE cs.student_id=p_student AND cs.status='active' AND public.is_current_class_tutor(cs.class_id));
 IF auth.uid() IS NULL OR allowed IS NOT TRUE THEN RAISE EXCEPTION 'Không có quyền đọc học sinh.' USING ERRCODE='42501'; END IF;
 SELECT * INTO mapping FROM public.student_oj_accounts WHERE student_id=p_student AND state='active';
 IF p_session IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM csat_internal.session_roster(p_session) r WHERE r.student_id=p_student) THEN RAISE EXCEPTION 'Học sinh không thuộc buổi.' USING ERRCODE='42501'; END IF;
  IF public.is_admin() IS NOT TRUE AND (public.parent_access()->>'student_id' IS DISTINCT FROM p_student::text) AND NOT EXISTS(SELECT 1 FROM public.sessions s WHERE s.session_id=p_session AND public.is_current_class_tutor(s.class_id)) THEN RAISE EXCEPTION 'Không có quyền đọc buổi.' USING ERRCODE='42501'; END IF;
  SELECT * INTO contest FROM public.oj_session_contests WHERE session_id=p_session;
  SELECT count(*) INTO total FROM csat_internal.session_roster(p_session);
  SELECT coalesce(jsonb_agg(jsonb_build_object('profile_id',m.profile_id,'revision',m.grant_revision,'mapping_revision',m.revision) ORDER BY m.profile_id),'[]'::jsonb) INTO roster
  FROM csat_internal.session_roster(p_session) r JOIN public.student_oj_accounts m USING(student_id) JOIN public.students st USING(student_id)
  WHERE m.state='active' AND m.instance_id=mapping.instance_id AND st.is_deleted IS NOT TRUE;
 END IF;
 RETURN jsonb_build_object('mapping',CASE WHEN mapping.student_id IS NULL THEN NULL ELSE to_jsonb(mapping) END,'access',public.parent_access(),
 'contest_groups',csat_internal.oj_groups(p_session), 'contest_ids',coalesce(to_jsonb(contest.contest_ids),'[]'::jsonb),'contest_revision',contest.revision,'roster',coalesce(roster,'[]'::jsonb),
 'roster_complete',coalesce(total=jsonb_array_length(roster),false) AND NOT EXISTS(
 SELECT 1 FROM public.sessions s JOIN public.class_fee_history h USING(class_id)
 WHERE s.session_id=p_session AND h.source='baseline' AND s.date<h.effective_from
 AND NOT EXISTS(SELECT 1 FROM public.session_roster_verifications v WHERE v.session_id=p_session)));
END $$;

-- Only used when OJ supports activity details. Attendance supplies lesson slots,
-- including assignments to absent students. A tutor only sees their own classes.
CREATE FUNCTION public.oj_practice_context(p_student uuid,p_actor uuid,p_until date) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE claims text:=current_setting('request.jwt.claims',true); u auth.users; result jsonb; lessons jsonb;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Server only' USING ERRCODE='42501'; END IF;
 SELECT * INTO u FROM auth.users WHERE id=p_actor AND (banned_until IS NULL OR banned_until<now());
 IF u.id IS NULL THEN RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',u.id,'app_metadata',u.raw_app_meta_data)::text,true);
 result:=csat_internal.oj_account_context(p_student,NULL);
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'date',s.date,'start_time',s.start_time,'end_time',s.end_time,'attended',a.status='attended',
   'contest_ids',coalesce(m.contest_ids,'{}'),'contest_groups',csat_internal.oj_groups(s.session_id)
 ) ORDER BY s.date,s.session_id),'[]'::jsonb) INTO lessons
 FROM public.session_attendance a JOIN public.sessions s USING(session_id)
 LEFT JOIN public.oj_session_contests m USING(session_id)
 WHERE a.student_id=p_student AND s.status<>'cancelled' AND s.date<=p_until
   AND (public.is_admin() OR (result->'access'->>'state'='active' AND result->'access'->>'student_id'=p_student::text)
        OR public.is_current_class_tutor(s.class_id));
 PERFORM set_config('request.jwt.claims',claims,true);
 RETURN result || jsonb_build_object('lessons',lessons);
END $$;
REVOKE ALL ON FUNCTION public.oj_practice_context(uuid,uuid,date) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.oj_practice_context(uuid,uuid,date) TO service_role;

INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_46');
NOTIFY pgrst,'reload schema';
COMMIT;
