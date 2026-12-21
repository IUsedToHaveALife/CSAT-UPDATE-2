CREATE OR REPLACE FUNCTION public.parent_portal(p_student_id uuid DEFAULT NULL,p_month text DEFAULT NULL,p_review_page integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  access_info jsonb := public.parent_access();
  sid uuid := (access_info->>'student_id')::uuid;
  months text[];
  chosen text;
BEGIN
 IF access_info->>'state' IS DISTINCT FROM 'active' OR sid IS NULL OR
    (p_student_id IS NOT NULL AND p_student_id<>sid) THEN
   RAISE EXCEPTION 'Không có quyền phụ huynh.' USING ERRCODE='42501';
 END IF;
 SELECT ARRAY(
   SELECT DISTINCT to_char(s.date,'YYYY-MM') AS ym
   FROM csat_internal.effective_attendance a JOIN public.sessions s USING(session_id)
   WHERE a.student_id=sid AND a.status='attended' AND s.status='completed'
     AND s.date <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
     AND EXISTS (SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=sid)
   ORDER BY ym DESC
 ) INTO months;
 chosen := CASE WHEN p_month=ANY(months) THEN p_month ELSE months[1] END;
 RETURN public.parent_learning_portal(NULL,sid,chosen,p_review_page)
   || jsonb_build_object('studyMonths',months);
END $$;
