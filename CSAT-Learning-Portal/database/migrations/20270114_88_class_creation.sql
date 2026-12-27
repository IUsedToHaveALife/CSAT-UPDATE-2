BEGIN;
-- Unknown for pre-existing classes. A single enrollment does not imply private tutoring.
ALTER TABLE public.classes ADD COLUMN teaching_format text CHECK(teaching_format IN ('group','individual'));
DO $$ DECLARE body text; BEGIN
 body:=regexp_replace(pg_get_viewdef('public.class_current_state'::regclass,true),';[[:space:]]*$','');
 EXECUTE 'CREATE OR REPLACE VIEW public.class_current_state WITH (security_invoker=true) AS SELECT old.*,c.teaching_format FROM ('||body||') old JOIN public.classes c USING(class_id)';
END $$;

CREATE FUNCTION csat_internal.check_class_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status='active' AND
    (SELECT teaching_format FROM public.classes WHERE class_id=NEW.class_id FOR UPDATE)='individual'
    AND EXISTS(SELECT FROM public.class_students WHERE class_id=NEW.class_id AND status='active' AND student_id<>NEW.student_id)
 THEN RAISE EXCEPTION 'Lớp 1–1 đã có học sinh.' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.check_class_capacity() FROM PUBLIC;
CREATE TRIGGER check_class_capacity BEFORE INSERT OR UPDATE OF status,class_id,student_id ON public.class_students
 FOR EACH ROW EXECUTE FUNCTION csat_internal.check_class_capacity();

CREATE FUNCTION public.class_candidates() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM csat_internal.require_admin();
 RETURN (SELECT coalesce(jsonb_agg(item ORDER BY item.name,item.id),'[]') FROM (
   SELECT s.student_id id,s.name,s.status,s.date_of_birth dob,
    coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.class_id,'name',c.name) ORDER BY c.name)
     FROM public.class_enrollments e JOIN public.classes c USING(class_id)
     WHERE e.student_id=s.student_id AND e.left_on IS NULL AND c.status='active'),'[]') rooms
   FROM public.students s WHERE s.is_deleted IS NOT TRUE
 ) item);
END $$;

CREATE FUNCTION public.class_conflicts(p_data jsonb, p_except uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM csat_internal.require_admin();
 RETURN (SELECT coalesce(jsonb_agg(item ORDER BY item.day,item.start_time),'[]') FROM (
   SELECT s.date AS day,left(s.start_time::text,5) start_time,left(s.end_time::text,5) end_time,
          c.name room,coalesce(s.tutor_id_snapshot,csat_internal.tutor_on(s.class_id,s.date))=(p_data->>'tutor_id')::uuid tutor,
          ARRAY(SELECT st.name FROM csat_internal.session_roster(s.session_id) r JOIN public.students st USING(student_id)
            WHERE r.student_id IN (SELECT (x->>'student_id')::uuid FROM jsonb_array_elements(p_data->'students') x)
            ORDER BY st.name) students
   FROM public.sessions s JOIN public.classes c USING(class_id)
   WHERE s.class_id IS DISTINCT FROM p_except AND s.status<>'cancelled'
     AND EXISTS(SELECT FROM jsonb_to_recordset(p_data->'sessions') a(date date,start_time time,end_time time)
       WHERE s.date=a.date AND s.start_time<a.end_time AND s.end_time>a.start_time)
 ) item WHERE item.tutor OR cardinality(item.students)>0);
END $$;

ALTER FUNCTION public.create_class_with_learning(jsonb,uuid) RENAME TO open_course;
ALTER FUNCTION public.open_course(jsonb,uuid) SET SCHEMA csat_internal;
REVOKE ALL ON FUNCTION csat_internal.open_course(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.create_class_with_learning(p_data jsonb,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; cid uuid; clash jsonb; fmt text:=coalesce(p_data->>'teaching_format','group'); slots jsonb:=p_data->'fixed_week';
BEGIN
 PERFORM csat_internal.require_admin();
 IF fmt NOT IN ('individual','group') OR (fmt='individual' AND jsonb_array_length(p_data->'students')>1)
 THEN RAISE EXCEPTION 'Lớp 1–1 chỉ nhận tối đa một học sinh.' USING ERRCODE='22023'; END IF;
 -- Legacy course imports may open a course before scheduling it.
 IF (slots IS NOT NULL OR p_data ? 'teaching_format') AND coalesce(jsonb_array_length(p_data->'sessions'),0)=0
 THEN RAISE EXCEPTION 'Cần ít nhất một buổi học.' USING ERRCODE='22023'; END IF;
 PERFORM FROM public.tutors WHERE tutor_id=(p_data->>'tutor_id')::uuid FOR UPDATE;
 PERFORM FROM public.students WHERE student_id IN
   (SELECT (x->>'student_id')::uuid FROM jsonb_array_elements(p_data->'students') x) ORDER BY student_id FOR UPDATE;
 result:=csat_internal.open_course(p_data,p_request_id);
 cid:=(result->>'class_id')::uuid;
 -- A replay must not reset a weekly timetable that was subsequently edited.
 IF (SELECT teaching_format FROM public.classes WHERE class_id=cid) IS NOT NULL THEN RETURN result; END IF;
 IF EXISTS(SELECT FROM public.class_students m JOIN public.students s USING(student_id) WHERE m.class_id=cid AND s.is_deleted)
 THEN RAISE EXCEPTION 'Học sinh không còn trong danh sách.' USING ERRCODE='22023'; END IF;
 UPDATE public.classes SET teaching_format=fmt WHERE class_id=cid;
 IF slots IS NOT NULL THEN
   IF jsonb_typeof(slots)<>'array' OR jsonb_array_length(slots)=0 OR (p_data->>'end_date')::date-(p_data->>'start_date')::date>93
   THEN RAISE EXCEPTION 'Kiểm tra lịch tuần và khoảng ngày học.' USING ERRCODE='22023'; END IF;
   PERFORM public.class_week(cid,0,slots);
   IF EXISTS(WITH planned AS (
      SELECT d::date AS day,(x->>'start_time')::time st,(x->>'end_time')::time et
      FROM generate_series((p_data->>'start_date')::timestamp,(p_data->>'end_date')::timestamp,interval '1 day') d,
      jsonb_array_elements(slots) x WHERE extract(dow FROM d)=(x->>'dayOfWeek')::int
    ), actual AS (SELECT date,start_time,end_time FROM public.sessions WHERE class_id=cid)
    (SELECT * FROM planned EXCEPT ALL SELECT * FROM actual) UNION ALL (SELECT * FROM actual EXCEPT ALL SELECT * FROM planned))
   THEN RAISE EXCEPTION 'Danh sách buổi học không khớp lịch tuần.' USING ERRCODE='22023'; END IF;
 END IF;
 clash:=public.class_conflicts(p_data,cid)->0;
 IF clash IS NOT NULL THEN
   RAISE EXCEPTION 'Trùng lịch % tại lớp % ngày % lúc %.',
    CASE WHEN (clash->>'tutor')::boolean THEN 'gia sư' ELSE array_to_string(ARRAY(SELECT jsonb_array_elements_text(clash->'students')),', ') END,
    clash->>'room',clash->>'day',clash->>'start_time' USING ERRCODE='23505';
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.class_candidates(),public.class_conflicts(jsonb,uuid),public.create_class_with_learning(jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.class_candidates(),public.class_conflicts(jsonb,uuid),public.create_class_with_learning(jsonb,uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270114_88');
NOTIFY pgrst,'reload schema';
COMMIT;
