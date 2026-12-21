BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(7100032);

CREATE TABLE csat_internal.other_versions (
 class_id uuid PRIMARY KEY REFERENCES public.classes ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 1
);
CREATE TABLE csat_internal.other_contests (
 class_id uuid REFERENCES public.classes ON DELETE CASCADE,
 contest_id bigint CHECK(contest_id BETWEEN 1 AND 9007199254740991),
 link_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 position integer NOT NULL,
 assigned date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
 PRIMARY KEY(class_id,contest_id)
);
-- Snapshot the audience when a contest is assigned. Existing assignments retain
-- their original audience and individual feedback keys, even across repeated links.
CREATE TABLE csat_internal.other_members (
 link_id uuid REFERENCES csat_internal.other_contests(link_id) ON DELETE CASCADE,
 student_id uuid REFERENCES public.students ON DELETE CASCADE,
 available_from date NOT NULL,legacy_key text,
 PRIMARY KEY(link_id,student_id)
);
REVOKE ALL ON csat_internal.other_versions,csat_internal.other_contests,csat_internal.other_members FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO csat_internal.other_contests(class_id,contest_id,position,assigned)
 SELECT s.class_id,g.contest_id,row_number() OVER(PARTITION BY s.class_id ORDER BY min(s.date),g.contest_id),min(s.date)
 FROM csat_internal.oj_contest_groups g JOIN public.sessions s USING(session_id)
 WHERE g.category='other' GROUP BY s.class_id,g.contest_id;
INSERT INTO csat_internal.other_versions(class_id) SELECT DISTINCT class_id FROM csat_internal.other_contests;
INSERT INTO csat_internal.other_members(link_id,student_id,available_from,legacy_key)
 SELECT o.link_id,r.student_id,min(s.date),
   (array_agg(s.session_id::text||'_'||g.contest_id||'_other' ORDER BY s.date DESC,s.start_time DESC,s.session_id))[1]
 FROM csat_internal.oj_contest_groups g JOIN public.sessions s USING(session_id)
 JOIN csat_internal.other_contests o ON o.class_id=s.class_id AND o.contest_id=g.contest_id
 CROSS JOIN LATERAL csat_internal.session_roster(s.session_id) r
 WHERE g.category='other' AND s.status<>'cancelled' GROUP BY o.link_id,r.student_id;
-- Preserve the order of all remaining links, including old unclassified IDs.
UPDATE public.oj_session_contests m SET revision=revision+1,contest_ids=ARRAY(
 SELECT v FROM unnest(m.contest_ids) WITH ORDINALITY AS u(v,ord)
 WHERE NOT EXISTS(SELECT FROM csat_internal.oj_contest_groups g WHERE g.session_id=m.session_id AND g.contest_id=v AND category='other')
 OR EXISTS(SELECT FROM csat_internal.oj_contest_groups g WHERE g.session_id=m.session_id AND g.contest_id=v AND category<>'other')
 ORDER BY ord)
 WHERE EXISTS(SELECT FROM csat_internal.oj_contest_groups g WHERE g.session_id=m.session_id AND g.category='other');
DELETE FROM csat_internal.oj_contest_groups WHERE category='other';
ALTER TABLE csat_internal.oj_contest_groups ADD CONSTRAINT lesson_categories CHECK(category IN ('classwork','homework'));
CREATE TRIGGER audit_other AFTER INSERT OR DELETE ON csat_internal.other_contests
 FOR EACH ROW EXECUTE FUNCTION csat_internal.audit_business_write('class_id');

CREATE FUNCTION public.oj_save_other_contests(p_class uuid,p_values bigint[],p_revision integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE rev integer;
BEGIN
 IF auth.uid() IS NULL OR p_class IS NULL OR (public.is_admin() IS NOT TRUE AND public.is_current_class_tutor(p_class) IS NOT TRUE)
 THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_advisory_xact_lock(7100032);
 SELECT revision INTO rev FROM csat_internal.other_versions WHERE class_id=p_class FOR UPDATE;
 IF coalesce(rev,0) IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Danh sách đã thay đổi. Hãy tải lại.' USING ERRCODE='40001'; END IF;
 IF p_values IS NULL OR coalesce(array_ndims(p_values),1)<>1 OR cardinality(p_values)>1000 OR
   cardinality(p_values)<>(SELECT count(DISTINCT v) FROM unnest(p_values) v WHERE v BETWEEN 1 AND 9007199254740991)
 THEN RAISE EXCEPTION 'Danh sách cuộc thi không hợp lệ.' USING ERRCODE='22023'; END IF;
 INSERT INTO csat_internal.other_versions(class_id) VALUES(p_class) ON CONFLICT(class_id)
 DO UPDATE SET revision=other_versions.revision+1;
 DELETE FROM csat_internal.other_contests WHERE class_id=p_class AND contest_id<>ALL(p_values);
 WITH added AS (
   INSERT INTO csat_internal.other_contests(class_id,contest_id,position)
   SELECT p_class,v,ord FROM unnest(p_values) WITH ORDINALITY AS u(v,ord)
   ON CONFLICT DO NOTHING RETURNING link_id,assigned
 )
 INSERT INTO csat_internal.other_members(link_id,student_id,available_from)
 SELECT a.link_id,cs.student_id,a.assigned FROM added a CROSS JOIN public.class_students cs
 JOIN public.students st USING(student_id) WHERE cs.class_id=p_class AND cs.status='active' AND st.is_deleted IS NOT TRUE;
 UPDATE csat_internal.other_contests SET position=array_position(p_values,contest_id) WHERE class_id=p_class;
END $$;
REVOKE ALL ON FUNCTION public.oj_save_other_contests(uuid,bigint[],integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.oj_save_other_contests(uuid,bigint[],integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.oj_grants_workspace(p_class uuid DEFAULT NULL,p_search text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE adm boolean:=public.is_admin(); BEGIN
 IF auth.uid() IS NULL OR (NOT adm AND public.current_tutor_id() IS NULL) THEN RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501'; END IF;
 IF p_class IS NOT NULL AND NOT adm AND NOT public.is_current_class_tutor(p_class) THEN RAISE EXCEPTION 'Không có quyền lớp.' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('classes',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT c.class_id,c.name,m.organization_id,coalesce(m.revision,0) revision FROM public.classes c LEFT JOIN public.oj_class_organizations m USING(class_id) WHERE adm OR public.is_current_class_tutor(c.class_id) ORDER BY c.name LIMIT 200)x),'[]'::jsonb),
 'students',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT s.student_id,s.name,m.profile_id,m.username,m.state,coalesce(m.revision,0) revision,
 (SELECT request_id FROM public.oj_connection_operations o WHERE o.student_id=s.student_id AND o.state='pending') pending_request
 FROM public.students s LEFT JOIN public.student_oj_accounts m USING(student_id) WHERE s.is_deleted IS NOT TRUE AND s.name ILIKE '%'||left(coalesce(p_search,''),80)||'%'
 AND (p_class IS NULL AND adm OR EXISTS(SELECT 1 FROM public.class_students cs WHERE cs.student_id=s.student_id AND cs.class_id=p_class AND cs.status='active')) ORDER BY s.name LIMIT 100)x),'[]'::jsonb),
 'other_ids',ARRAY(SELECT contest_id FROM csat_internal.other_contests WHERE class_id=p_class ORDER BY position),
 'other_revision',coalesce((SELECT revision FROM csat_internal.other_versions WHERE class_id=p_class),0),
 'sessions',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT s.session_id,s.date,s.start_time,csat_internal.oj_groups(s.session_id) contest_groups,coalesce(m.contest_ids,'{}') contest_ids,coalesce(m.revision,0) revision FROM public.sessions s LEFT JOIN public.oj_session_contests m USING(session_id) WHERE s.class_id=p_class ORDER BY s.date DESC,s.start_time DESC LIMIT 100)x),'[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.oj_practice_context(p_student uuid,p_actor uuid,p_until date) RETURNS jsonb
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
 result:=result || jsonb_build_object('lessons',lessons,'other',coalesce((
 SELECT jsonb_agg(jsonb_build_object('id',o.link_id,'room',o.class_id,'date',a.available_from,
 'legacy',a.legacy_key,'contest_id',o.contest_id,'revision',v.revision,'roster',coalesce(r.members,'[]'::jsonb),
 'roster_complete',r.n=r.mapped) ORDER BY a.available_from DESC,o.link_id)
 FROM csat_internal.other_contests o JOIN csat_internal.other_versions v USING(class_id)
 JOIN csat_internal.other_members a USING(link_id)
 CROSS JOIN LATERAL (
  SELECT count(*) n,count(m.profile_id) mapped,
   jsonb_agg(jsonb_build_object('profile_id',m.profile_id,'revision',m.grant_revision,'mapping_revision',m.revision)
    ORDER BY m.profile_id) FILTER(WHERE m.profile_id IS NOT NULL) members
  FROM csat_internal.other_members x JOIN public.students st USING(student_id)
  LEFT JOIN public.student_oj_accounts m ON m.student_id=x.student_id AND m.state='active'
    AND m.instance_id=(result->'mapping'->>'instance_id')::uuid
  WHERE x.link_id=o.link_id AND x.available_from<=p_until AND st.is_deleted IS NOT TRUE
 ) r
 WHERE a.student_id=p_student AND a.available_from<=p_until AND
   (public.is_admin() OR (result->'access'->>'state'='active' AND result->'access'->>'student_id'=p_student::text)
     OR public.is_current_class_tutor(o.class_id))
 ),'[]'::jsonb));
 PERFORM set_config('request.jwt.claims',claims,true);
 RETURN result;
END $$;

NOTIFY pgrst,'reload schema';
COMMIT;
