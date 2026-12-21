BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF (SELECT max(version) FROM csat_internal.schema_migrations) IS DISTINCT FROM '20261220_50' THEN
  RAISE EXCEPTION 'Migration 51 requires migration 50';
 END IF;
END $$;

-- This is the staff roster only. Every score read still checks the pupil's OJ grant.
CREATE FUNCTION public.oj_session_roster(p_session uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; students jsonb; version integer;
BEGIN
 SELECT class_id INTO cid FROM public.sessions WHERE session_id=p_session AND status<>'cancelled';
 IF auth.uid() IS NULL OR cid IS NULL OR
    (public.is_admin() IS NOT TRUE AND public.is_current_class_tutor(cid) IS NOT TRUE) THEN
  RAISE EXCEPTION 'Không có quyền xem bảng điểm của buổi.' USING ERRCODE='42501';
 END IF;
 SELECT revision INTO version FROM public.oj_session_contests WHERE session_id=p_session;
 SELECT coalesce(jsonb_agg(jsonb_build_object('student_id',s.student_id,'name',s.name,
   'revision',m.revision,'connected',coalesce(m.state='active',false)) ORDER BY s.name,s.student_id),'[]'::jsonb)
 INTO students FROM csat_internal.session_roster(p_session) roster
 JOIN public.students s USING(student_id) LEFT JOIN public.student_oj_accounts m USING(student_id)
 WHERE s.is_deleted IS NOT TRUE AND (public.is_admin() OR EXISTS (
  SELECT FROM public.class_students cs WHERE cs.class_id=cid AND cs.student_id=s.student_id AND cs.status='active'));
 RETURN jsonb_build_object('revision',coalesce(version,0),'students',students);
END $$;
REVOKE ALL ON FUNCTION public.oj_session_roster(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.oj_session_roster(uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_51');
NOTIFY pgrst,'reload schema';
COMMIT;
