-- Student-scoped read model. Does not widen table policies or write permissions.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_42') THEN RAISE EXCEPTION 'Apply 42 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261114_43') THEN RAISE EXCEPTION 'Migration 43 already applied'; END IF;
END $$;

CREATE FUNCTION public.student_detail(p_student_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE profile jsonb; today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
 IF public.is_admin() IS NOT TRUE AND NOT EXISTS(
  SELECT FROM public.students s JOIN public.class_students cs USING(student_id)
  JOIN public.classes c USING(class_id)
  WHERE s.student_id=p_student_id AND s.is_deleted IS NOT TRUE
   AND cs.status='active' AND c.status='active' AND public.is_current_class_tutor(c.class_id)
 ) THEN RAISE EXCEPTION 'Bạn không còn phụ trách học sinh này.' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('student_id',s.student_id,'name',s.name,'date_of_birth',s.date_of_birth,
  'old_age',s.old_age,'province',s.province,'student_contact',s.student_contact,'parent_number',s.parent_number,
  'parent_link',s.parent_link,'parent_name',s.parent_name,'status',s.status,'is_deleted',s.is_deleted,
  'notes',s.notes,'created_at',s.created_at,'revision',s.revision)
 INTO profile FROM public.students s WHERE s.student_id=p_student_id;
 IF profile IS NULL THEN RAISE EXCEPTION 'Không tìm thấy học sinh.' USING ERRCODE='P0002'; END IF;
 RETURN jsonb_build_object('student',profile,
  'enrolledClasses',(SELECT coalesce(jsonb_agg(jsonb_build_object('class_id',c.class_id,'status',cs.status,
   'tuition_fee_per_session',csat_internal.tuition_on(c.class_id,p_student_id,today),
   'classes',jsonb_build_object('class_id',c.class_id,'name',c.name,'status',c.status,
    'tutors',jsonb_build_object('name',t.name))) ORDER BY c.name,c.class_id),'[]')
   FROM public.class_students cs JOIN public.classes c USING(class_id)
   LEFT JOIN public.tutors t ON t.tutor_id=csat_internal.tutor_on(c.class_id,today) WHERE cs.student_id=p_student_id),
  'attendance',(SELECT coalesce(jsonb_agg(jsonb_build_object('attendance_id',a.attendance_id,
   'status',a.status,'notes',a.notes,'tuition_fee_snapshot',a.tuition_fee_snapshot,
   'sessions',jsonb_build_object('date',s.date,'start_time',s.start_time,'end_time',s.end_time,
    'status',s.status,'classes',jsonb_build_object('name',c.name))) ORDER BY s.date DESC,s.start_time DESC,a.attendance_id),'[]')
   FROM csat_internal.effective_attendance a JOIN public.sessions s USING(session_id)
   LEFT JOIN public.classes c USING(class_id) WHERE a.student_id=p_student_id),
  'payments',(SELECT coalesce(jsonb_agg(to_jsonb(p)||jsonb_build_object('classes',jsonb_build_object('name',c.name),
   'balance',csat_internal.payment_balance(p.payment_id),
   'adjustment_amount',coalesce((SELECT sum(a.tuition_delta) FROM public.billing_adjustments a WHERE a.payment_id=p.payment_id),0))
   ORDER BY p.created_at DESC,p.payment_id),'[]') FROM public.payments p
   LEFT JOIN public.classes c USING(class_id) WHERE p.student_id=p_student_id),
  'reviews',(SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('tutors',jsonb_build_object('name',t.name),
   'classes',jsonb_build_object('name',c.name),'corrections',coalesce((SELECT jsonb_agg(jsonb_build_object(
    'correction_id',x.correction_id,'message',x.message,'created_at',x.created_at) ORDER BY x.created_at,x.correction_id)
    FROM public.review_corrections x WHERE x.review_id=r.review_id),'[]'::jsonb))
   ORDER BY r.month_year DESC,r.created_at DESC,r.review_id),'[]') FROM public.student_reviews r
   LEFT JOIN public.tutors t USING(tutor_id) LEFT JOIN public.classes c USING(class_id) WHERE r.student_id=p_student_id));
END $$;
REVOKE ALL ON FUNCTION public.student_detail(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.student_detail(uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261114_43');
NOTIFY pgrst,'reload schema';
COMMIT;
