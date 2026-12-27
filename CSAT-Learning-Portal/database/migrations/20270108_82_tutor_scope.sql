BEGIN;
-- Both roles use authenticated. Keep the administrative views and restrict the raw prices.
REVOKE EXECUTE ON FUNCTION public.tutor_payment_accounts(),public.tutor_record_receipt(uuid,uuid,numeric) FROM PUBLIC,anon,authenticated,service_role;
REVOKE SELECT ON public.class_students,public.session_attendance FROM authenticated;
GRANT SELECT(class_id,student_id,status,created_at) ON public.class_students TO authenticated;
GRANT SELECT(attendance_id,session_id,student_id,status,notes,absence_reason) ON public.session_attendance TO authenticated;

ALTER POLICY "Tutor_View_Assigned_Students" ON public.students USING (
 EXISTS(SELECT FROM public.class_students cs JOIN public.classes c USING(class_id)
   WHERE cs.student_id=students.student_id AND cs.status='active' AND c.status='active'
   AND public.is_current_class_tutor(c.class_id))
);
CREATE POLICY tutor_assigned_review_scope ON public.student_reviews AS RESTRICTIVE FOR SELECT TO authenticated
 USING(public.is_admin() OR (
   (tutor_id=public.current_tutor_id() OR review_status='published')
   AND EXISTS(SELECT FROM public.class_students cs JOIN public.classes c USING(class_id)
     WHERE cs.class_id=student_reviews.class_id AND cs.student_id=student_reviews.student_id
     AND cs.status='active' AND c.status='active' AND public.is_current_class_tutor(c.class_id))
 ));

DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.current_student_fee(uuid,uuid)'::regprocedure);
 IF strpos(d,'RETURN csat_internal.tuition_on')=0 THEN RAISE EXCEPTION 'Unexpected fee reader'; END IF;
 EXECUTE replace(d,'RETURN csat_internal.tuition_on','IF public.is_admin() IS NOT TRUE THEN RETURN NULL; END IF; RETURN csat_internal.tuition_on');
 d:=pg_get_functiondef('public.attendance_effective_values(uuid)'::regprocedure);
 IF strpos(d,'a.tuition_fee_snapshot')=0 THEN RAISE EXCEPTION 'Unexpected attendance reader'; END IF;
 EXECUTE replace(d,'a.tuition_fee_snapshot','CASE WHEN public.is_admin() THEN a.tuition_fee_snapshot END');
 d:=pg_get_functiondef('public.session_attendance_roster(uuid)'::regprocedure);
 IF strpos(d,'to_jsonb(a)')=0 THEN RAISE EXCEPTION 'Unexpected roster'; END IF;
 EXECUTE replace(d,'to_jsonb(a)',$q$CASE WHEN public.is_admin() THEN to_jsonb(a) ELSE jsonb_build_object(
   'attendance_id',a.attendance_id,'student_id',a.student_id,'session_id',a.session_id,
   'status',a.status,'notes',a.notes,'absence_reason',a.absence_reason) END$q$);
 d:=pg_get_functiondef('public.tutor_month_summary(date,date)'::regprocedure);
 IF strpos(d,'RETURN result;')=0 THEN RAISE EXCEPTION 'Unexpected earnings summary'; END IF;
 EXECUTE replace(d,'RETURN result;',$q$RETURN result-'tuition'-'csat';$q$);
END $$;

CREATE OR REPLACE FUNCTION public.tutor_billing_history(p_period text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE tid uuid:=public.current_tutor_id(); periods jsonb; snapshot jsonb;
BEGIN
 IF tid IS NULL THEN RAISE EXCEPTION 'Tài khoản gia sư không hợp lệ.' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(label ORDER BY label DESC),'[]') INTO periods FROM (
   SELECT DISTINCT billing_period AS label FROM public.sessions WHERE tutor_id_snapshot=tid AND status='completed' AND billing_period IS NOT NULL
 ) q;
 IF p_period IS NULL THEN RETURN jsonb_build_object('periods',periods); END IF;
 snapshot:=csat_internal.billing_snapshot(NULL,NULL,p_period,tid);
 RETURN jsonb_build_object('periods',periods,'totalTutorSalary',snapshot->'totalTutorSalary','sessions',
  (SELECT coalesce(jsonb_agg(jsonb_build_object(
   'session_id',s->'session_id','class_id',s->'class_id','class_name',s->'class_name',
   'date',s->'date','start_time',s->'start_time','end_time',s->'end_time','net',s->'net',
   'attended',(SELECT count(*) FROM jsonb_array_elements(s->'attendance') a WHERE a->>'status'='attended'),
   'total',jsonb_array_length(s->'attendance')) ORDER BY ord),'[]')
   FROM jsonb_array_elements(snapshot->'sessions') WITH ORDINALITY entries(s,ord)));
END $$;

-- Preserve the complete administrative projection. Tutors only read active assigned classes.
ALTER FUNCTION public.student_detail(uuid) SET SCHEMA csat_internal;
REVOKE ALL ON FUNCTION csat_internal.student_detail(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.student_detail(p_student_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rooms uuid[]; result jsonb;
BEGIN
 IF public.is_admin() THEN RETURN csat_internal.student_detail(p_student_id); END IF;
 SELECT array_agg(c.class_id) INTO rooms FROM public.class_students cs JOIN public.classes c USING(class_id)
 WHERE cs.student_id=p_student_id AND cs.status='active' AND c.status='active' AND public.is_current_class_tutor(c.class_id);
 IF rooms IS NULL THEN RAISE EXCEPTION 'Bạn không còn phụ trách học sinh này.' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('student',jsonb_build_object('student_id',s.student_id,'name',s.name,'date_of_birth',s.date_of_birth,
   'old_age',s.old_age,'province',s.province,'student_contact',s.student_contact,'status',s.status,
   'parent_opt_out',s.parent_opt_out,'parent_name',CASE WHEN NOT s.parent_opt_out THEN s.parent_name END,
   'parent_number',CASE WHEN NOT s.parent_opt_out THEN s.parent_number END,'parent_link',CASE WHEN NOT s.parent_opt_out THEN s.parent_link END,
   'parent_linked',EXISTS(SELECT FROM public.parent_student_links l WHERE l.student_id=s.student_id)),
   'payments','[]'::jsonb,
   'enrolledClasses',(SELECT jsonb_agg(jsonb_build_object('class_id',c.class_id,'status','active','classes',
     jsonb_build_object('class_id',c.class_id,'name',c.name,'status',c.status,'tutors',jsonb_build_object('name',t.name))) ORDER BY c.name)
     FROM public.classes c LEFT JOIN public.tutors t ON t.tutor_id=public.current_tutor_id() WHERE c.class_id=ANY(rooms)),
   'attendance',(SELECT coalesce(jsonb_agg(jsonb_build_object('attendance_id',a.attendance_id,'status',a.status,'notes',a.notes,
     'sessions',jsonb_build_object('date',x.date,'start_time',x.start_time,'end_time',x.end_time,'status',x.status,
       'classes',jsonb_build_object('name',c.name))) ORDER BY x.date DESC,x.start_time DESC),'[]')
     FROM csat_internal.effective_attendance a JOIN public.sessions x USING(session_id) JOIN public.classes c USING(class_id)
     WHERE a.student_id=s.student_id AND x.class_id=ANY(rooms)),
   'reviews',(SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('tutors',jsonb_build_object('name',t.name),
     'classes',jsonb_build_object('name',c.name),'corrections',coalesce((SELECT jsonb_agg(jsonb_build_object(
     'correction_id',x.correction_id,'message',x.message,'created_at',x.created_at) ORDER BY x.created_at)
     FROM public.review_corrections x WHERE x.review_id=r.review_id),'[]'::jsonb)) ORDER BY r.month_year DESC,r.created_at DESC),'[]')
     FROM public.student_reviews r JOIN public.classes c USING(class_id) LEFT JOIN public.tutors t ON t.tutor_id=r.tutor_id
     WHERE r.student_id=s.student_id AND r.class_id=ANY(rooms) AND (r.review_status='published' OR r.tutor_id=public.current_tutor_id())))
 INTO result FROM public.students s WHERE s.student_id=p_student_id AND s.is_deleted IS NOT TRUE;
 IF result IS NULL THEN RAISE EXCEPTION 'Không tìm thấy học sinh.' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.student_detail(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.student_detail(uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270108_82');
NOTIFY pgrst,'reload schema';
COMMIT;
