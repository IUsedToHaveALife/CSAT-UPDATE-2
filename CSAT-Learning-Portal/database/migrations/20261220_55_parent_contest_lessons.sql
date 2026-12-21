-- Only the linked child's sessions. The OJ grant, roster and publication checks run separately.
CREATE OR REPLACE FUNCTION public.parent_contest_lessons(p_student uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE access_info jsonb:=public.parent_access();
BEGIN
 IF p_student IS NULL OR access_info->>'state' IS DISTINCT FROM 'active'
 OR access_info->>'student_id' IS DISTINCT FROM p_student::text THEN
   RAISE EXCEPTION 'Không có quyền xem lịch sử.' USING ERRCODE='42501';
 END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',s.session_id,'room',s.class_id,'date',s.date,'attended',coalesce(a.status='attended',false),
   'groups',csat_internal.oj_groups(s.session_id),'revision',m.revision
 ) ORDER BY s.date DESC,s.start_time DESC,s.session_id)
 FROM public.sessions s JOIN public.oj_session_contests m USING(session_id)
 LEFT JOIN csat_internal.effective_attendance a ON a.session_id=s.session_id AND a.student_id=p_student
 WHERE s.status<>'cancelled' AND s.date<=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 AND EXISTS(SELECT FROM csat_internal.oj_contest_groups g WHERE g.session_id=s.session_id)
 AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)), '[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.parent_contest_lessons(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_contest_lessons(uuid) TO authenticated;
