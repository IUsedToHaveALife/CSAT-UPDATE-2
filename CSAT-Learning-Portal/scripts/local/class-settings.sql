CREATE TABLE IF NOT EXISTS csat_internal.program_directions (
 code text PRIMARY KEY, description text NOT NULL DEFAULT '', revision integer NOT NULL DEFAULT 0
);
CREATE OR REPLACE FUNCTION csat_internal.student_grade(dob date, today date DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
RETURNS smallint LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT CASE WHEN g BETWEEN 1 AND 12 THEN g::smallint END
 FROM (SELECT csat_internal.peer_year(today)-extract(year FROM dob)::int-5 AS g) calc
$$;
REVOKE ALL ON FUNCTION csat_internal.student_grade(date,date) FROM PUBLIC;
CREATE OR REPLACE VIEW csat_internal.peer_active AS
 SELECT p.student_id,csat_internal.student_grade(s.date_of_birth) AS grade,p.started,csat_internal.peer_year((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS school_year,p.revision AS profile_revision,
 m.instance_id,m.profile_id,m.grant_id,m.grant_revision,m.revision AS mapping_revision
 FROM csat_internal.peer_profile p JOIN public.students s USING(student_id)
 JOIN public.student_oj_accounts m USING(student_id)
 WHERE m.state='active' AND s.is_deleted IS NOT TRUE AND p.started IS NOT NULL AND csat_internal.student_grade(s.date_of_birth) IS NOT NULL AND EXISTS(
 SELECT FROM public.class_students cs JOIN public.classes c USING(class_id)
 WHERE cs.student_id=p.student_id AND cs.status='active' AND c.status='active');
REVOKE ALL ON csat_internal.peer_active FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.peer_profile(p_student uuid,p_class uuid,p_change jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
 yr int:=csat_internal.peer_year(today); g int; d date; rowdata csat_internal.peer_profile;
BEGIN
 IF auth.uid() IS NULL OR p_class IS NULL OR public.is_current_class_tutor(p_class) IS NOT TRUE THEN
   RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501'; END IF;
 PERFORM public.learning_progress_view(p_student,p_class);
 SELECT csat_internal.student_grade(date_of_birth) INTO g FROM public.students WHERE student_id=p_student;
 IF p_change IS NOT NULL THEN
   PERFORM 1 FROM public.students WHERE student_id=p_student FOR UPDATE;
   IF (p_change->>'version')::int IS DISTINCT FROM coalesce((SELECT revision FROM csat_internal.peer_profile WHERE student_id=p_student),0)
     THEN RAISE EXCEPTION 'Thông tin vừa thay đổi. Vui lòng tải lại.' USING ERRCODE='40001'; END IF;
   IF p_change->>'action'='save' AND g IS NOT NULL
    AND p_change->>'started' ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    d:=(p_change->>'started'||'-01')::date;
    IF d>today OR d<date '2000-01-01' THEN RAISE EXCEPTION 'Tháng bắt đầu không hợp lệ.' USING ERRCODE='22023';END IF;
   ELSIF (p_change->>'action') IS DISTINCT FROM 'clear' THEN
    RAISE EXCEPTION 'Kiểm tra khối lớp và tháng bắt đầu.' USING ERRCODE='22023';
   END IF;
   INSERT INTO csat_internal.peer_profile AS p VALUES(p_student,CASE WHEN d IS NOT NULL THEN g END,yr,d,1,auth.uid(),now())
    ON CONFLICT(student_id) DO UPDATE SET grade=excluded.grade,school_year=yr,started=d,revision=p.revision+1,actor=auth.uid(),updated_at=now();
   IF d IS NULL THEN DELETE FROM csat_internal.peer_score WHERE student_id=p_student;END IF;
 END IF;
 SELECT * INTO rowdata FROM csat_internal.peer_profile WHERE student_id=p_student;
 RETURN jsonb_build_object('grade',g,
  'started',to_char(rowdata.started,'YYYY-MM'),'year',yr,'version',coalesce(rowdata.revision,0),'month',to_char(today,'YYYY-MM'));
END $$;
REVOKE ALL ON FUNCTION public.peer_profile(uuid,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.peer_profile(uuid,uuid,jsonb) TO authenticated;
