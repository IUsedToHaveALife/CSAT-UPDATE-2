-- Additive. Existing learning plans and monthly reviews remain the source for their own panels.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261130_45') THEN RAISE EXCEPTION 'Apply migration 45 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261220_49') THEN RAISE EXCEPTION 'Migration 49 already applied'; END IF;
END $$;

-- Append-only revisions. Each exam version is independent. Hide a record by appending a private revision.
CREATE TABLE csat_internal.learning_progress (
 class_id uuid NOT NULL REFERENCES public.classes ON DELETE CASCADE,
 student_id uuid REFERENCES public.students ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('topic','assessment','exam')),
 ref text NOT NULL,
 revision integer NOT NULL CHECK (revision>0),
 published boolean NOT NULL,
 body jsonb NOT NULL,
 actor uuid NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind='topic')=(student_id IS NULL)),
 UNIQUE NULLS NOT DISTINCT(class_id,student_id,kind,ref,revision)
);
ALTER TABLE csat_internal.learning_progress ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.learning_progress FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX learning_progress_student ON csat_internal.learning_progress(student_id,class_id);

CREATE FUNCTION public.record_learning_progress(p_class uuid,p_student uuid,p_kind text,p_ref text,p_revision integer,p_publish boolean,p_body jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE previous csat_internal.learning_progress; topic csat_internal.learning_progress;
 part jsonb; points numeric:=0; credited numeric:=0; missing numeric:=0; status text;
 rows jsonb:='[]'; course text; seen text[]:='{}';
BEGIN
 IF auth.uid() IS NULL OR (public.is_admin() IS NOT TRUE AND public.is_current_class_tutor(p_class) IS NOT TRUE)
  OR NOT EXISTS(SELECT FROM public.classes c WHERE c.class_id=p_class AND c.status='active')
  OR (p_kind IS DISTINCT FROM 'topic' AND NOT EXISTS(SELECT FROM public.class_students cs JOIN public.students st USING(student_id)
    WHERE cs.class_id=p_class AND cs.student_id=p_student AND cs.status='active' AND st.is_deleted IS NOT TRUE))
 THEN RAISE EXCEPTION 'Không có quyền cập nhật hồ sơ này.' USING ERRCODE='42501'; END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('topic','assessment','exam') OR p_revision IS NULL OR p_revision<0 OR p_publish IS NULL
  OR jsonb_typeof(p_body) IS DISTINCT FROM 'object' OR octet_length(p_body::text)>16000 OR p_ref IS NULL
  OR (p_kind='topic')<>(p_student IS NULL) OR (p_kind='exam' AND p_ref !~ '^[a-f0-9-]{36}$')
  OR (p_kind<>'exam' AND p_ref !~ '^(A0[1-9]|B(0[1-9]|1[0-5])|C(0[1-9]|1[0-3])|D0[1-7])$')
 THEN RAISE EXCEPTION 'Phạm vi đánh giá không hợp lệ.' USING ERRCODE='22023'; END IF;
 -- Serialize a class's topic edits with its per-student assessments and exam snapshots.
 PERFORM 1 FROM public.classes WHERE class_id=p_class FOR UPDATE;
 SELECT * INTO previous FROM csat_internal.learning_progress WHERE class_id=p_class AND student_id IS NOT DISTINCT FROM p_student
 AND kind=p_kind AND ref=p_ref ORDER BY revision DESC LIMIT 1;
 IF coalesce(previous.revision,0)<>p_revision THEN RAISE EXCEPTION 'Dữ liệu vừa thay đổi. Hãy tải lại.' USING ERRCODE='40001'; END IF;
 IF p_kind='topic' THEN
  IF jsonb_typeof(p_body->'taught') IS DISTINCT FROM 'boolean' OR coalesce(p_body->>'target','') NOT IN ('800','1000','1200','1500','1800','2000')
  THEN RAISE EXCEPTION 'Kiểm tra mức điểm chủ đề.' USING ERRCODE='22023'; END IF;
  p_body:=jsonb_build_object('target',(p_body->>'target')::integer,'taught',p_body->'taught');
  -- Re-saving an unchanged topic must not invalidate the class's existing assessments.
  IF previous.body=p_body AND previous.published=p_publish THEN RETURN previous.revision; END IF;
 ELSIF p_kind='assessment' THEN
  SELECT * INTO topic FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='topic' AND ref=p_ref ORDER BY revision DESC LIMIT 1;
  IF topic.published IS NOT TRUE OR topic.body->>'taught'<>'true' OR topic.revision IS DISTINCT FROM (p_body->>'topic_revision')::integer
  THEN RAISE EXCEPTION 'Chủ đề chưa dạy, chưa công bố hoặc đã thay đổi.' USING ERRCODE='40001'; END IF;
  IF coalesce(p_body->>'level','') NOT IN ('help','growing','solid','master') OR length(btrim(coalesce(p_body->>'reason',''))) NOT BETWEEN 1 AND 600
  THEN RAISE EXCEPTION 'Cần mức đánh giá và minh chứng của gia sư.' USING ERRCODE='22023'; END IF;
  p_body:=jsonb_build_object('level',p_body->>'level','reason',btrim(p_body->>'reason'),'topic_revision',topic.revision);
 ELSE
  IF length(btrim(coalesce(p_body->>'school',''))) NOT BETWEEN 1 AND 120 OR length(btrim(coalesce(p_body->>'exam',''))) NOT BETWEEN 1 AND 120
   OR length(btrim(coalesce(p_body->>'source',''))) NOT BETWEEN 1 AND 400 OR length(btrim(coalesce(p_body->>'note',''))) NOT BETWEEN 1 AND 1000
   OR coalesce(p_body->>'year','') !~ '^20[0-9]{2}$' OR length(btrim(coalesce(p_body->>'version',''))) NOT BETWEEN 1 AND 50
   OR jsonb_typeof(p_body->'parts') IS DISTINCT FROM 'array' OR jsonb_array_length(p_body->'parts') NOT BETWEEN 1 AND 30
  THEN RAISE EXCEPTION 'Kiểm tra đề thi, nguồn và nhận xét.' USING ERRCODE='22023'; END IF;
  FOR part IN SELECT * FROM jsonb_array_elements(p_body->'parts') LOOP
   course:=part->>'code';
   IF course IS NULL OR course !~ '^(A0[1-9]|B(0[1-9]|1[0-5])|C(0[1-9]|1[0-3])|D0[1-7])$' OR course=ANY(seen)
    OR coalesce(part->>'points','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' OR (part->>'points')::numeric<=0
    OR coalesce(part->>'target','') NOT IN ('800','1000','1200','1500','1800','2000')
   THEN RAISE EXCEPTION 'Mỗi chủ đề chỉ ghi một lần, kèm điểm và mức yêu cầu.' USING ERRCODE='22023'; END IF;
   seen:=array_append(seen,course);
   points:=points+(part->>'points')::numeric;
   SELECT * INTO topic FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='topic' AND ref=course ORDER BY revision DESC LIMIT 1;
   status:=NULL;
   IF topic.published AND topic.body->>'taught'='true' AND topic.body->>'target'=part->>'target' THEN
    SELECT CASE WHEN published AND body->>'topic_revision'=topic.revision::text THEN body->>'level' END INTO status
    FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='assessment' AND student_id=p_student AND ref=course ORDER BY revision DESC LIMIT 1;
   END IF;
   IF status IN ('solid','master') THEN credited:=credited+(part->>'points')::numeric;
   ELSIF status IS NULL THEN missing:=missing+(part->>'points')::numeric; END IF;
   rows:=rows||jsonb_build_array(jsonb_build_object('code',course,'target',(part->>'target')::integer,'points',(part->>'points')::numeric));
  END LOOP;
  p_body:=jsonb_build_object('school',p_body->>'school','exam',p_body->>'exam','year',(p_body->>'year')::integer,'source',p_body->>'source',
    'version',p_body->>'version','note',p_body->>'note','parts',rows,'total',points,'unknown',missing,'credited',CASE WHEN missing<points THEN credited END);
  IF previous.revision IS NOT NULL AND (previous.body-ARRAY['note','total','credited','unknown']) IS DISTINCT FROM (p_body-ARRAY['note','total','credited','unknown'])
  THEN RAISE EXCEPTION 'Hãy tạo phiên bản mới khi thay đề.' USING ERRCODE='22023'; END IF;
 END IF;
 INSERT INTO csat_internal.learning_progress(class_id,student_id,kind,ref,revision,published,body,actor)
 VALUES(p_class,p_student,p_kind,p_ref,p_revision+1,p_publish,p_body,auth.uid());
 RETURN p_revision+1;
END $$;

CREATE FUNCTION public.learning_progress_view(p_student uuid,p_class uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE family boolean:=p_class IS NULL; entries jsonb; upcoming jsonb; access jsonb;
BEGIN
 IF family THEN
  access:=public.parent_access();
  IF access->>'state' IS DISTINCT FROM 'active' OR access->>'student_id' IS DISTINCT FROM p_student::text
  THEN RAISE EXCEPTION 'Không có quyền xem học sinh.' USING ERRCODE='42501'; END IF;
  SELECT jsonb_build_object('class_name',c.name,'date',s.date,'start_time',s.start_time,'title',lr.published->>'title')
  INTO upcoming FROM public.sessions s JOIN public.classes c USING(class_id)
  JOIN public.class_students cs ON cs.class_id=s.class_id AND cs.student_id=p_student AND cs.status='active'
  LEFT JOIN public.learning_records lr ON lr.session_id=s.session_id AND lr.kind='session'
  WHERE s.status='scheduled' AND c.status='active' AND (s.date+s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now()
   AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)
  ORDER BY s.date,s.start_time,s.session_id LIMIT 1;
 ELSIF (public.is_admin() IS NOT TRUE AND public.is_current_class_tutor(p_class) IS NOT TRUE)
 OR NOT EXISTS(SELECT FROM public.class_students cs JOIN public.students st USING(student_id) JOIN public.classes c USING(class_id)
  WHERE cs.class_id=p_class AND cs.student_id=p_student AND cs.status='active' AND c.status='active' AND st.is_deleted IS NOT TRUE)
 THEN RAISE EXCEPTION 'Không có quyền đọc hồ sơ này.' USING ERRCODE='42501'; END IF;
 WITH eligible AS (
  SELECT e.*,c.name AS class_name FROM csat_internal.learning_progress e JOIN public.classes c USING(class_id)
  WHERE (p_class IS NULL OR e.class_id=p_class) AND (e.student_id IS NULL OR e.student_id=p_student)
  AND c.status='active' AND EXISTS(SELECT FROM public.class_students cs WHERE cs.class_id=e.class_id AND cs.student_id=p_student AND cs.status='active')
 ), latest AS (
  SELECT DISTINCT ON (class_id,kind,ref) * FROM eligible ORDER BY class_id,kind,ref,revision DESC
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('class_id',x.class_id,'class_name',x.class_name,'kind',x.kind,'ref',x.ref,'revision',x.revision,
   'published',x.published,'body',x.body,'recorded_at',x.recorded_at,'history',
   CASE WHEN x.kind='exam' THEN (SELECT jsonb_agg(to_jsonb(h) ORDER BY h.month DESC) FROM (
    SELECT DISTINCT ON (to_char(e.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM'))
     to_char(e.recorded_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM') AS month,e.body->'credited' AS credited,e.body->'unknown' AS unknown,e.body->>'note' AS note
    FROM eligible e WHERE e.class_id=x.class_id AND e.kind=x.kind AND e.ref=x.ref AND e.published
    ORDER BY 1,e.revision DESC) h)
   WHEN NOT family AND x.kind='assessment' THEN (SELECT jsonb_agg(jsonb_build_object('at',e.recorded_at,'actor',e.actor,'level',e.body->>'level','reason',e.body->>'reason','published',e.published) ORDER BY e.revision DESC)
     FROM eligible e WHERE e.class_id=x.class_id AND e.kind=x.kind AND e.ref=x.ref) END)
   ORDER BY x.class_name,x.kind,x.ref),'[]'::jsonb) INTO entries
 FROM latest x WHERE NOT family OR (x.published AND (x.kind<>'assessment' OR EXISTS(
   SELECT FROM latest t WHERE t.class_id=x.class_id AND t.kind='topic' AND t.ref=x.ref AND t.published AND t.body->>'taught'='true' AND t.revision::text=x.body->>'topic_revision')));
 RETURN jsonb_build_object('entries',entries,'next_lesson',upcoming);
END $$;
REVOKE ALL ON FUNCTION public.learning_progress_view(uuid,uuid),public.record_learning_progress(uuid,uuid,text,text,integer,boolean,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.learning_progress_view(uuid,uuid),public.record_learning_progress(uuid,uuid,text,text,integer,boolean,jsonb) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_49');
NOTIFY pgrst,'reload schema';
COMMIT;
