-- Multiple students, one verified guardian per student. Keep existing identities and grants.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(7100030);
ALTER TABLE public.parent_student_links DROP CONSTRAINT parent_one_student;

CREATE OR REPLACE FUNCTION public.parent_access() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH identity AS (
   SELECT p.parent_id,p.revision contact_revision,i.revision,p.active AND i.state='active' enabled
   FROM public.parent_identity_links i JOIN public.parent_accounts p USING(parent_id)
   WHERE i.auth_uid=auth.uid() AND csat_internal.parent_identity_allowed(auth.uid())
 ), children AS (
   SELECT s.student_id,s.name FROM identity i JOIN public.parent_student_links l USING(parent_id)
   JOIN public.students s USING(student_id) WHERE i.enabled AND s.is_deleted IS NOT TRUE
 )
 SELECT coalesce((SELECT jsonb_build_object('state',CASE WHEN EXISTS(SELECT FROM children) THEN 'active' ELSE 'blocked' END,
   'parent_id',parent_id,'revision',revision,'contact_revision',contact_revision,
   'student_id',CASE WHEN (SELECT count(*) FROM children)=1 THEN (SELECT student_id FROM children LIMIT 1) END,
   'children',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.name,c.student_id) FROM children c),'[]'))
   FROM identity),jsonb_build_object('state','unlinked'))
$$;
CREATE FUNCTION csat_internal.family_access(sid uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN sid IS NOT NULL AND a->>'state'='active' AND a->'children' @> jsonb_build_array(jsonb_build_object('student_id',sid))
   THEN (a-'children')||jsonb_build_object('student_id',sid) ELSE jsonb_build_object('state','blocked') END
 FROM (SELECT public.parent_access() a) r
$$;
REVOKE ALL ON FUNCTION csat_internal.family_access(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Use checked substitutions so earlier projection and roster fixes remain intact.
DO $$ DECLARE d text; fn text; BEGIN
 FOREACH fn IN ARRAY ARRAY['public.parent_portal(uuid,text,integer)','public.learning_progress_view(uuid,uuid)',
    'public.parent_contest_lessons(uuid)','csat_internal.oj_account_context(uuid,uuid)'] LOOP
   d:=pg_get_functiondef(fn::regprocedure);
   IF strpos(d,'public.parent_access()')=0 THEN RAISE EXCEPTION 'Missing access check in %',fn; END IF;
   IF fn LIKE 'public.parent_portal(%' THEN
     d:=replace(d,'public.parent_access()','csat_internal.family_access(coalesce(p_student_id,(public.parent_access()->>''student_id'')::uuid))');
   ELSE
     d:=replace(d,'public.parent_access()','csat_internal.family_access(p_student)');
   END IF;
   EXECUTE d;
 END LOOP;
 d:=pg_get_functiondef('public.admin_start_account_removal(text,uuid,text,uuid,integer)'::regprocedure);
 IF strpos(d,'INTO parents FROM public.parent_student_links WHERE student_id=p_id;')=0 THEN RAISE EXCEPTION 'Unexpected removal function'; END IF;
 EXECUTE replace(d,'SELECT coalesce(array_agg(parent_id),''{}'') INTO parents FROM public.parent_student_links WHERE student_id=p_id;',
 $body$
   -- Delete only this relationship. A separate parent operation owns Auth cleanup.
   WITH lost AS (DELETE FROM public.parent_student_links WHERE student_id=p_id RETURNING parent_id)
   UPDATE public.parent_accounts p SET revision=revision+1,updated_at=now(),updated_by=auth.uid()
   FROM lost WHERE p.parent_id=lost.parent_id;
 $body$);
 d:=pg_get_functiondef('csat_internal.save_student_profile(uuid,jsonb,integer)'::regprocedure);
 IF strpos(d,'IF p.parent_id IS NOT NULL AND v_phone IS NULL')=0 THEN RAISE EXCEPTION 'Unexpected contact writer'; END IF;
 EXECUTE replace(d,'IF p.parent_id IS NOT NULL AND v_phone IS NULL',
 $body$
 IF p.parent_id IS NOT NULL AND (p.phone IS DISTINCT FROM v_phone OR p.display_name IS DISTINCT FROM btrim(n.parent_name)) THEN
   RAISE EXCEPTION 'Đổi liên hệ chung ở mục Phụ huynh.' USING ERRCODE='22023';
 END IF;
 IF p.parent_id IS NOT NULL AND v_phone IS NULL$body$);
END $$;

CREATE FUNCTION public.parent_family() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a jsonb:=public.parent_access(); today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
 IF a->>'state' IS DISTINCT FROM 'active' THEN RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501'; END IF;
 RETURN (SELECT jsonb_build_object('month',to_char(today,'YYYY-MM'),'children',jsonb_agg(
   jsonb_build_object('student_id',ch.student_id,'name',ch.name,
   'classes',coalesce((SELECT jsonb_agg(c.name ORDER BY c.name) FROM public.class_students cs JOIN public.classes c USING(class_id)
      WHERE cs.student_id=ch.student_id AND cs.status='active' AND c.status='active'),'[]'),
   'upcoming',(SELECT jsonb_build_object('date',s.date,'time',s.start_time,'name',c.name)
      FROM public.sessions s JOIN public.classes c USING(class_id) JOIN public.class_students cs USING(class_id)
      WHERE cs.student_id=ch.student_id AND cs.status='active' AND c.status='active' AND s.status='scheduled'
      AND (s.date+s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now()
      AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=ch.student_id)
      ORDER BY s.date,s.start_time,s.session_id LIMIT 1),
   'attendance',(SELECT jsonb_build_object('total',count(*),'present',count(*) FILTER(WHERE att.status='attended'))
      FROM public.sessions s JOIN csat_internal.effective_attendance att USING(session_id)
      WHERE att.student_id=ch.student_id AND s.status='completed' AND s.date BETWEEN date_trunc('month',today)::date AND today
      AND att.status IN ('attended','absent') AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=ch.student_id)),
   'review',(SELECT jsonb_build_object('summary',r.summary_done,'month',r.month_year,'period',r.review_period)
      FROM public.student_reviews r WHERE r.student_id=ch.student_id AND r.review_status='published'
      ORDER BY r.month_year DESC,r.updated_at DESC,r.review_id LIMIT 1),
   'oj',EXISTS(SELECT FROM public.student_oj_accounts m WHERE m.student_id=ch.student_id AND m.state='active'))
   ORDER BY ch.name,ch.student_id))
   FROM jsonb_to_recordset(a->'children') AS ch(student_id uuid,name text));
END $$;
REVOKE ALL ON FUNCTION public.parent_family() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_family() TO authenticated;

CREATE TABLE csat_internal.family_changes(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, changed_at timestamptz NOT NULL DEFAULT now(),
 actor uuid, parent_id uuid NOT NULL, previous_ids uuid[], next_ids uuid[], reason text NOT NULL
);
REVOKE ALL ON csat_internal.family_changes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_save_family(p_parent_id uuid,p_display_name text,p_phone text,p_students uuid[],p_active boolean,p_revision integer,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pid uuid:=coalesce(p_parent_id,gen_random_uuid()); p public.parent_accounts; old_ids uuid[];
BEGIN
 PERFORM csat_internal.require_admin(); PERFORM pg_advisory_xact_lock(7100030);
 p_phone:=csat_internal.parent_phone_domestic(p_phone);
 IF p_phone IS NULL OR length(btrim(coalesce(p_display_name,''))) NOT BETWEEN 1 AND 150
   OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 300 OR p_active IS NULL OR p_students IS NULL
   OR (p_parent_id IS NULL AND cardinality(p_students)=0) OR cardinality(p_students)<>(SELECT count(DISTINCT x) FROM unnest(p_students) x)
 THEN RAISE EXCEPTION 'Kiểm tra thông tin gia đình.' USING ERRCODE='22023'; END IF;
 SELECT * INTO p FROM public.parent_accounts WHERE parent_id=pid FOR UPDATE;
 IF p_parent_id IS NOT NULL AND (p.parent_id IS NULL OR p.revision IS DISTINCT FROM p_revision) THEN
   RAISE EXCEPTION 'Hồ sơ đã thay đổi.' USING ERRCODE='40001'; END IF;
 SELECT ARRAY(SELECT student_id FROM public.parent_student_links WHERE parent_id=pid ORDER BY student_id) INTO old_ids;
 PERFORM 1 FROM public.students WHERE student_id=ANY(p_students) ORDER BY student_id FOR UPDATE;
 IF cardinality(p_students)<>(SELECT count(*) FROM public.students WHERE student_id=ANY(p_students) AND is_deleted IS NOT TRUE)
 THEN RAISE EXCEPTION 'Học sinh không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT FROM public.parent_student_links WHERE student_id=ANY(p_students) AND parent_id<>pid)
 THEN RAISE EXCEPTION 'Cần chuyển liên kết riêng.' USING ERRCODE='23505'; END IF;
 IF p.parent_id IS NOT NULL AND (p.phone IS DISTINCT FROM p_phone OR NOT p_active) THEN
   UPDATE public.parent_identity_links SET state='blocked',revision=revision+1,reason='Family contact changed',
      updated_at=now(),updated_by=auth.uid() WHERE parent_id=pid;
 END IF;
 INSERT INTO public.parent_accounts(parent_id,display_name,phone,active,updated_by) VALUES(pid,btrim(p_display_name),p_phone,p_active,auth.uid())
 ON CONFLICT(parent_id) DO UPDATE SET display_name=excluded.display_name,phone=excluded.phone,active=excluded.active,
   revision=parent_accounts.revision+1,updated_at=now(),updated_by=auth.uid();
 DELETE FROM public.parent_student_links WHERE parent_id=pid AND NOT(student_id=ANY(p_students));
 UPDATE public.students SET parent_number=NULL,parent_name=NULL,parent_link=NULL,revision=revision+1
   WHERE student_id=ANY(old_ids) AND NOT(student_id=ANY(p_students));
 INSERT INTO public.parent_student_links(parent_id,student_id,created_by)
 SELECT pid,x,auth.uid() FROM unnest(p_students) x ON CONFLICT(parent_id,student_id) DO NOTHING;
 UPDATE public.students SET parent_number=p_phone,parent_name=btrim(p_display_name),revision=revision+1
 WHERE student_id=ANY(p_students) AND (parent_number IS DISTINCT FROM p_phone OR parent_name IS DISTINCT FROM btrim(p_display_name) OR NOT(student_id=ANY(old_ids)));
 INSERT INTO csat_internal.family_changes(actor,parent_id,previous_ids,next_ids,reason) VALUES(auth.uid(),pid,old_ids,p_students,btrim(p_reason));
 RETURN pid;
END $$;

CREATE FUNCTION public.admin_move_child(p_student uuid,p_from uuid,p_to uuid,p_from_revision integer,p_to_revision integer,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE src public.parent_accounts; dst public.parent_accounts;
BEGIN
 PERFORM csat_internal.require_admin(); PERFORM pg_advisory_xact_lock(7100030);
 SELECT * INTO src FROM public.parent_accounts WHERE parent_id=p_from;
 SELECT * INTO dst FROM public.parent_accounts WHERE parent_id=p_to;
 IF p_from=p_to OR src.parent_id IS NULL OR dst.parent_id IS NULL OR NOT dst.active OR NOT EXISTS(
   SELECT FROM public.parent_student_links WHERE parent_id=p_from AND student_id=p_student)
 THEN RAISE EXCEPTION 'Kiểm tra liên kết.' USING ERRCODE='22023'; END IF;
 PERFORM public.admin_save_family(p_from,src.display_name,src.phone,ARRAY(SELECT student_id FROM public.parent_student_links WHERE parent_id=p_from AND student_id<>p_student),src.active,p_from_revision,p_reason);
 PERFORM public.admin_save_family(p_to,dst.display_name,dst.phone,ARRAY(SELECT student_id FROM public.parent_student_links WHERE parent_id=p_to)||p_student,dst.active,p_to_revision,p_reason);
END $$;
REVOKE ALL ON FUNCTION public.admin_save_family(uuid,text,text,uuid[],boolean,integer,text),public.admin_move_child(uuid,uuid,uuid,integer,integer,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_save_family(uuid,text,text,uuid[],boolean,integer,text),public.admin_move_child(uuid,uuid,uuid,integer,integer,text) TO authenticated;

-- Create a new child only after the admin confirmed an existing family.
CREATE FUNCTION public.admin_new_child(p_parent uuid,p_revision integer,p_name text,p_birth date,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.parent_accounts; sid uuid;
BEGIN
 PERFORM csat_internal.require_admin(); PERFORM pg_advisory_xact_lock(7100030);
 SELECT * INTO a FROM public.parent_accounts WHERE parent_id=p_parent AND active FOR UPDATE;
 IF NOT FOUND OR a.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Kiểm tra lại hồ sơ.' USING ERRCODE='40001'; END IF;
 IF p_birth IS NULL OR p_birth>current_date OR EXISTS(SELECT FROM public.students s JOIN public.parent_student_links l USING(student_id)
   WHERE l.parent_id=p_parent AND lower(btrim(s.name))=lower(btrim(p_name)) AND s.date_of_birth=p_birth)
 THEN RAISE EXCEPTION 'Kiểm tra ngày sinh hoặc học sinh đã có.' USING ERRCODE='22023'; END IF;
 sid:=(csat_internal.save_student_profile(NULL,jsonb_build_object('name',p_name,'date_of_birth',p_birth),NULL)->>'student_id')::uuid;
 PERFORM public.admin_save_family(p_parent,a.display_name,a.phone,ARRAY(SELECT student_id FROM public.parent_student_links WHERE parent_id=p_parent)||sid,a.active,p_revision,p_reason);
 RETURN sid;
END $$;
REVOKE ALL ON FUNCTION public.admin_new_child(uuid,integer,text,date,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_new_child(uuid,integer,text,date,text) TO authenticated;

-- Older clients must not replace the collection with a single selected child.
CREATE OR REPLACE FUNCTION public.admin_save_parent(p_parent_id uuid,p_display_name text,p_phone text,p_student_id uuid,p_active boolean,p_revision integer DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM csat_internal.require_admin(); PERFORM pg_advisory_xact_lock(7100030);
 IF EXISTS(SELECT FROM public.parent_student_links WHERE parent_id=p_parent_id AND student_id<>p_student_id)
 THEN RAISE EXCEPTION 'Dùng quản lý gia đình.' USING ERRCODE='40001'; END IF;
 RETURN public.admin_save_family(p_parent_id,p_display_name,p_phone,ARRAY[p_student_id],p_active,p_revision,'Hồ sơ một học sinh');
END $$;

DO $$ DECLARE d text; anchor text:='IF NOT p.active OR trim(p.display_name)'; BEGIN
 d:=pg_get_functiondef('public.admin_import_parent_contacts(jsonb)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected contact import'; END IF;
 EXECUTE replace(d,anchor,$guard$
   IF NOT EXISTS(SELECT FROM public.parent_student_links WHERE parent_id=p.parent_id AND student_id=s.student_id)
   THEN RAISE EXCEPTION 'Xác minh và thêm con trong hồ sơ phụ huynh.' USING ERRCODE='22023'; END IF;
   $guard$||anchor);
END $$;

CREATE OR REPLACE FUNCTION public.admin_parent_link_details(p_parents uuid[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM csat_internal.require_admin();
 IF cardinality(p_parents)>25 THEN RAISE EXCEPTION 'Tối đa 25 hồ sơ.' USING ERRCODE='22023'; END IF;
 RETURN coalesce((SELECT jsonb_object_agg(p.parent_id,jsonb_build_object('email',u.email,'accounts',
  (SELECT jsonb_object_agg(l.student_id,jsonb_build_object('username',m.username,'profile_id',m.profile_id,'state',m.state))
   FROM public.parent_student_links l JOIN public.student_oj_accounts m USING(student_id) WHERE l.parent_id=p.parent_id)))
 FROM public.parent_accounts p LEFT JOIN public.parent_identity_links i USING(parent_id) LEFT JOIN auth.users u ON u.id=i.auth_uid
 WHERE p.parent_id=ANY(p_parents)),'{}'::jsonb);
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261221_57');
NOTIFY pgrst,'reload schema';
COMMIT;
