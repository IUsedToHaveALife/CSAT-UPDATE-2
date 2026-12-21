-- Scoped tutor management: new student + enrollment, renewal, classification.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_41') THEN RAISE EXCEPTION 'Apply 41 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_42') THEN RAISE EXCEPTION 'Migration 42 already applied'; END IF;
END $$;

-- Reuse the contact/identity writer without granting tutors arbitrary profile access.
ALTER FUNCTION public.admin_save_student(uuid,jsonb,integer) SET SCHEMA csat_internal;
ALTER FUNCTION csat_internal.admin_save_student(uuid,jsonb,integer) RENAME TO save_student_profile;
REVOKE ALL ON FUNCTION csat_internal.save_student_profile(uuid,jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;
DO $$ DECLARE d text; anchor text:='PERFORM csat_internal.require_admin();'; BEGIN
 d:=pg_get_functiondef('csat_internal.save_student_profile(uuid,jsonb,integer)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected student writer'; END IF;
 EXECUTE replace(d,anchor,'');
END $$;
CREATE FUNCTION public.admin_save_student(p_student_id uuid,p_data jsonb,p_revision integer DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ BEGIN
 PERFORM csat_internal.require_admin();
 RETURN csat_internal.save_student_profile(p_student_id,p_data,p_revision);
END $$;
REVOKE ALL ON FUNCTION public.admin_save_student(uuid,jsonb,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_save_student(uuid,jsonb,integer) TO authenticated;

CREATE FUNCTION public.tutor_create_class_student(p_class_id uuid,p_data jsonb,p_fee numeric,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.classes; student jsonb; sid uuid; prior jsonb; payload jsonb;
 today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
 IF public.current_tutor_id() IS NULL THEN RAISE EXCEPTION 'Không có quyền gia sư.' USING ERRCODE='42501'; END IF;
 -- Same accounting lock/order as manage_class, followed by current assignment recheck.
 PERFORM pg_advisory_xact_lock(20260908,1);
 SELECT * INTO c FROM public.classes WHERE class_id=p_class_id FOR UPDATE;
 IF NOT FOUND OR public.is_current_class_tutor(p_class_id) IS NOT TRUE THEN
  RAISE EXCEPTION 'Bạn không phụ trách lớp này.' USING ERRCODE='42501'; END IF;
 payload:=jsonb_build_object('class_id',p_class_id,'student',p_data,'fee',p_fee);
 prior:=csat_internal.start_operation('tutor_create_class_student',p_request_id,payload);
 IF prior IS NOT NULL THEN RETURN prior; END IF;
 IF c.status<>'active' OR p_fee IS NULL OR p_fee::text IN ('NaN','Infinity','-Infinity') OR p_fee<0 OR p_fee>=100000000 OR p_fee<>round(p_fee,2)
  OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Lớp hoặc hồ sơ/học phí không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT FROM jsonb_object_keys(p_data) k WHERE k NOT IN
  ('name','date_of_birth','province','student_contact','parent_number','parent_link','parent_name','notes'))
  OR length(btrim(coalesce(p_data->>'name',''))) NOT BETWEEN 2 AND 200
  OR length(coalesce(p_data->>'province',''))>200 OR length(coalesce(p_data->>'parent_name',''))>150
  OR length(coalesce(p_data->>'parent_number',''))>20 OR length(coalesce(p_data->>'parent_link',''))>2000
  OR length(coalesce(p_data->>'student_contact',''))>2000 OR length(coalesce(p_data->>'notes',''))>2000 THEN
  RAISE EXCEPTION 'Hồ sơ học sinh không hợp lệ.' USING ERRCODE='22023'; END IF;
 student:=csat_internal.save_student_profile(NULL,p_data,NULL); sid:=(student->>'student_id')::uuid;
 INSERT INTO public.class_students(class_id,student_id,tuition_fee_per_session,status) VALUES(p_class_id,sid,p_fee,'active');
 INSERT INTO public.class_enrollments(class_id,student_id,joined_on,source,actor_id) VALUES(p_class_id,sid,today,'enrollment',auth.uid());
 INSERT INTO public.student_fee_history(class_id,student_id,effective_from,fee,source,reason,actor_id)
 VALUES(p_class_id,sid,today,p_fee,'change','Thêm học sinh mới vào lớp',auth.uid());
 RETURN csat_internal.finish_operation('tutor_create_class_student',p_request_id,payload,
  jsonb_build_object('student_id',sid,'class_id',p_class_id,'message','Đã thêm học sinh vào lớp.'));
END $$;
REVOKE ALL ON FUNCTION public.tutor_create_class_student(uuid,jsonb,numeric,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tutor_create_class_student(uuid,jsonb,numeric,uuid) TO authenticated;

DO $$ DECLARE d text; anchor text:=$a$p_action NOT IN ('add_sessions','cancel_sessions')$a$;
 replay text:='IF prior IS NOT NULL THEN RETURN prior;END IF;'; boundary text:=' reason:=coalesce'; BEGIN
 d:=pg_get_functiondef('csat_internal.manage_class_core(text,uuid,jsonb,uuid)'::regprocedure);
 IF strpos(d,anchor)=0 OR strpos(d,replay)=0 OR strpos(d,boundary)=0 THEN RAISE EXCEPTION 'Unexpected tutor class action guard'; END IF;
 d:=replace(d,anchor,$a$p_action NOT IN ('add_sessions','cancel_sessions','extend')$a$);
 -- A replay still requires the current assignment; never trust a previous permission.
 d:=replace(d,replay,'');
 d:=replace(d,boundary,$a$ IF prior IS NOT NULL THEN RETURN prior;END IF;
 IF public.is_admin() IS NOT TRUE AND p_action='extend' THEN
  IF p_data ? 'sessions' OR (p_data->>'start_date')::date IS NULL OR (p_data->>'end_date')::date IS NULL
   OR (p_data->>'end_date')::date-(p_data->>'start_date')::date NOT BETWEEN 0 AND 93
   OR jsonb_typeof(p_data->'schedule_configs') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'Chọn lịch gia hạn trong tối đa 93 ngày.' USING ERRCODE='22023'; END IF;
  IF jsonb_array_length(p_data->'schedule_configs') NOT BETWEEN 1 AND 21 OR EXISTS(
   SELECT FROM jsonb_array_elements(p_data->'schedule_configs') cfg
   WHERE coalesce((cfg->>'dayOfWeek')::integer,-1) NOT BETWEEN 0 AND 6 OR cfg->>'start_time' IS NULL OR cfg->>'end_time' IS NULL) THEN
   RAISE EXCEPTION 'Lịch tuần không hợp lệ.' USING ERRCODE='22023'; END IF;
 END IF;
 reason:=coalesce$a$);
 EXECUTE d;
END $$;

-- Keep the established RPC name, revision, E separation and audit contract.
DO $$ DECLARE d text; anchor text:='PERFORM csat_internal.require_admin();'; owner_anchor text:=' IF c.program_revision IS DISTINCT FROM p_revision'; BEGIN
 d:=pg_get_functiondef('public.admin_set_class_program(uuid,text,integer,text)'::regprocedure);
 IF strpos(d,anchor)=0 OR strpos(d,owner_anchor)=0 THEN RAISE EXCEPTION 'Unexpected classification guards'; END IF;
 d:=replace(d,anchor,$a$IF public.is_admin() IS NOT TRUE AND public.current_tutor_id() IS NULL THEN
  RAISE EXCEPTION 'Không có quyền đổi loại lớp.' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(20260908,1);$a$);
 -- Ownership must be checked before reading/validating the class curriculum.
 d:=replace(d,' IF p_code=''E'' AND EXISTS', $a$ IF public.is_admin() IS NOT TRUE AND public.is_current_class_tutor(p_class_id) IS NOT TRUE THEN
  RAISE EXCEPTION 'Bạn không phụ trách lớp này.' USING ERRCODE='42501'; END IF;
 IF p_code='E' AND EXISTS$a$);
 IF strpos(d,'Bạn không phụ trách lớp này.')=0 THEN RAISE EXCEPTION 'Unexpected E classification guard'; END IF;
 EXECUTE d;
END $$;
DO $$ DECLARE d text; anchor text:=$a$'class_name',c.name,'period',p.billing_period$a$; BEGIN
 d:=pg_get_functiondef('public.tutor_payment_accounts()'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected tutor payment projection'; END IF;
 EXECUTE replace(d,anchor,$a$'class_name',c.name,'class_id',c.class_id,'period',p.billing_period$a$);
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261109_42');
NOTIFY pgrst,'reload schema';
COMMIT;
