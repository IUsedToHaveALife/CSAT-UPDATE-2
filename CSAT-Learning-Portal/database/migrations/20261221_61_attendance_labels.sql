BEGIN;
CREATE OR REPLACE FUNCTION public.parent_growth(p_student uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
 start_month date:=date_trunc('month',today)::date;
 prior date:=(start_month-interval '1 month')::date;
 visible jsonb;
BEGIN
 IF csat_internal.family_access(p_student)->>'state' IS DISTINCT FROM 'active' THEN
   RAISE EXCEPTION 'Không có quyền xem tiến bộ.' USING ERRCODE='42501';
 END IF;
 visible:=public.learning_progress_view(p_student,NULL)->'entries';
 RETURN (WITH periods AS (
   SELECT prior AS first_day,least(start_month-1,prior+(today-start_month)) AS last_day
   UNION ALL SELECT start_month,today
 )
 SELECT jsonb_agg(jsonb_build_object('start',first_day,'end',last_day,
   'lessons',(SELECT coalesce(jsonb_agg(jsonb_build_object('room',s.class_id,'id',s.session_id,'date',s.date,
       'start',s.start_time,'status',a.status) ORDER BY s.date DESC,s.start_time DESC,s.session_id),'[]')
     FROM public.sessions s LEFT JOIN csat_internal.effective_attendance a ON a.session_id=s.session_id AND a.student_id=p_student
     WHERE s.status='completed' AND s.date BETWEEN first_day AND last_day
       AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)),
   'sessions',(SELECT jsonb_build_object('present',count(*) FILTER(WHERE a.status='attended'),
      'absent',count(*) FILTER(WHERE a.status='absent'))
     FROM csat_internal.effective_attendance a JOIN public.sessions s USING(session_id)
     WHERE a.student_id=p_student AND s.status='completed' AND s.date BETWEEN first_day AND last_day
      AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)),
   'topics',(SELECT coalesce(jsonb_agg(jsonb_build_object('room',x.class_id,'code',x.ref,
      'solid',coalesce(x.body->>'level' IN ('solid','master'),(x.body->>'mark')::int>=80,false),
      'since',(x.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) ORDER BY x.class_id,x.ref),'[]')
     FROM jsonb_array_elements(visible) e JOIN LATERAL (
       SELECT * FROM csat_internal.learning_progress l WHERE l.kind='assessment' AND l.student_id=p_student
        AND l.class_id=(e->>'class_id')::uuid AND l.ref=e->>'ref'
        AND l.recorded_at<((last_day+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
       ORDER BY l.revision DESC LIMIT 1
     ) x ON x.published AND x.body->>'topic_revision'=e#>>'{body,topic_revision}'
     WHERE e->>'kind'='assessment' AND (x.body->>'level' IN ('help','growing','solid','master') OR x.body->>'mark' IS NOT NULL))
 ) ORDER BY first_day) FROM periods);
END $$;
REVOKE ALL ON FUNCTION public.parent_growth(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_growth(uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261221_61');
NOTIFY pgrst,'reload schema';
COMMIT;
