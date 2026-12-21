BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261220_49') THEN RAISE EXCEPTION 'Apply migration 49 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261220_50') THEN RAISE EXCEPTION 'Migration 50 already applied'; END IF;
END $$;

-- Display order is independent of the assessment revision.
CREATE TABLE csat_internal.learning_order(
 class_id uuid REFERENCES public.classes ON DELETE CASCADE, ref text, position smallint NOT NULL CHECK(position BETWEEN 1 AND 99),
 PRIMARY KEY(class_id,ref)
);
ALTER TABLE csat_internal.learning_order ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.learning_order FROM PUBLIC,anon,authenticated,service_role;

-- Store only the reviewed exam specification, never an individual's results.
CREATE TABLE csat_internal.exam_specs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid REFERENCES public.classes ON DELETE CASCADE,
 body jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), actor uuid NOT NULL, active boolean NOT NULL DEFAULT true
);
ALTER TABLE csat_internal.exam_specs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.exam_specs FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.learning_exam_library(p_class uuid,p_student uuid,p_action text,p_ref uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item csat_internal.learning_progress; spec jsonb; admin boolean:=public.is_admin() IS TRUE; created uuid;
BEGIN
 IF auth.uid() IS NULL OR (NOT admin AND public.is_current_class_tutor(p_class) IS NOT TRUE)
  OR NOT EXISTS(SELECT FROM public.classes c JOIN public.class_students cs USING(class_id) JOIN public.students st USING(student_id)
   WHERE c.class_id=p_class AND cs.student_id=p_student AND c.status='active' AND cs.status='active' AND st.is_deleted IS NOT TRUE)
 THEN RAISE EXCEPTION 'Không có quyền xem kho đề.' USING ERRCODE='42501'; END IF;
 IF p_action IN ('share','global') THEN
  IF p_action='global' AND NOT admin THEN RAISE EXCEPTION 'Cần quyền quản trị.' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.classes WHERE class_id=p_class FOR UPDATE;
  SELECT * INTO item FROM csat_internal.learning_progress WHERE class_id=p_class AND student_id=p_student
   AND kind='exam' AND ref=p_ref::text ORDER BY revision DESC LIMIT 1;
  IF item.published IS NOT TRUE THEN RAISE EXCEPTION 'Chọn đề đã duyệt.' USING ERRCODE='22023'; END IF;
  spec:=item.body-ARRAY['note','total','credited','unknown','checks','mastered','requirements','due','other','library_id'];
  SELECT id INTO created FROM csat_internal.exam_specs WHERE active AND body=spec
    AND class_id IS NOT DISTINCT FROM (CASE WHEN p_action='share' THEN p_class END) LIMIT 1;
  IF created IS NULL THEN
   INSERT INTO csat_internal.exam_specs(class_id,body,actor) VALUES(CASE WHEN p_action='share' THEN p_class END,spec,auth.uid())
    RETURNING id INTO created;
  END IF;
 ELSIF p_action='retire' THEN
  UPDATE csat_internal.exam_specs SET active=false WHERE id=p_ref AND (class_id=p_class OR (class_id IS NULL AND admin));
  IF NOT FOUND THEN RAISE EXCEPTION 'Không thể ngừng dùng đề.' USING ERRCODE='42501'; END IF;
 ELSIF p_action IS DISTINCT FROM 'list' THEN RAISE EXCEPTION 'Thao tác không hợp lệ.' USING ERRCODE='22023';
 END IF;
 RETURN jsonb_build_object('admin',admin,'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'shared',class_id IS NULL,'body',body)
  ORDER BY created_at DESC,id) FROM csat_internal.exam_specs WHERE active AND (class_id=p_class OR class_id IS NULL)),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.learning_exam_library(uuid,uuid,text,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.learning_exam_library(uuid,uuid,text,uuid) TO authenticated;

-- Existing rows have no mark. Their confirmed level remains an explicit override.
CREATE OR REPLACE FUNCTION public.record_learning_progress(p_class uuid,p_student uuid,p_kind text,p_ref text,p_revision integer,p_publish boolean,p_body jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE previous csat_internal.learning_progress; topic csat_internal.learning_progress;
 library uuid; spec jsonb;
 part jsonb; points numeric:=0; credited numeric:=0; missing numeric:=0; status text;
 rows jsonb:='[]'; checks jsonb:='[]'; course text; skill text; skills text[]; weak text[];
 effort integer; absent boolean; settings jsonb; seen text[]:='{}'; mastered integer:=0; unclassified integer:=0; key text;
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
  IF p_body?'position' THEN
   IF jsonb_typeof(p_body->'position') IS DISTINCT FROM 'number' OR p_body->>'position' !~ '^[1-9][0-9]?$'
    THEN RAISE EXCEPTION 'Thứ tự phải từ 1 đến 99.' USING ERRCODE='22023'; END IF;
   INSERT INTO csat_internal.learning_order(class_id,ref,position) VALUES(p_class,p_ref,(p_body->>'position')::smallint)
    ON CONFLICT(class_id,ref) DO UPDATE SET position=excluded.position;
  END IF;
  p_body:=jsonb_build_object('target',(p_body->>'target')::integer,'taught',p_body->'taught');
  -- Re-saving an unchanged topic must not invalidate the class's existing assessments.
  IF previous.body=p_body AND previous.published=p_publish THEN RETURN previous.revision; END IF;
 ELSIF p_kind='assessment' THEN
  SELECT * INTO topic FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='topic' AND ref=p_ref ORDER BY revision DESC LIMIT 1;
  IF topic.published IS NOT TRUE OR topic.body->>'taught'<>'true' OR topic.revision IS DISTINCT FROM (p_body->>'topic_revision')::integer
  THEN RAISE EXCEPTION 'Chủ đề chưa dạy, chưa công bố hoặc đã thay đổi.' USING ERRCODE='40001'; END IF;
  IF (p_body->>'level' IS NULL AND p_body->>'mark' IS NULL)
    OR (p_body->>'level' IS NOT NULL AND p_body->>'level' NOT IN ('help','growing','solid','master','unknown'))
    OR (p_body->>'mark' IS NOT NULL AND (jsonb_typeof(p_body->'mark')<>'number' OR p_body->>'mark' NOT IN ('0','50','80','100')))
    OR jsonb_typeof(p_body->'reason') IS DISTINCT FROM 'string' OR length(btrim(p_body->>'reason')) NOT BETWEEN 1 AND 600
  THEN RAISE EXCEPTION 'Chọn điểm quan sát hoặc mức xác nhận và ghi minh chứng.' USING ERRCODE='22023'; END IF;
  p_body:=jsonb_build_object('level',p_body->>'level','mark',p_body->'mark','reason',btrim(p_body->>'reason'),'topic_revision',topic.revision);
 ELSE
  IF length(btrim(coalesce(p_body->>'school',''))) NOT BETWEEN 1 AND 120 OR length(btrim(coalesce(p_body->>'exam',''))) NOT BETWEEN 1 AND 120
   OR length(btrim(coalesce(p_body->>'source',''))) NOT BETWEEN 1 AND 400 OR length(btrim(coalesce(p_body->>'note',''))) NOT BETWEEN 1 AND 1000
   OR coalesce(p_body->>'year','') !~ '^20[0-9]{2}$' OR length(btrim(coalesce(p_body->>'version',''))) NOT BETWEEN 1 AND 50
   OR jsonb_typeof(p_body->'parts') IS DISTINCT FROM 'array' OR jsonb_array_length(p_body->'parts') NOT BETWEEN 1 AND 30
   OR coalesce(p_body->>'format','competition') NOT IN ('competition','specialized')
   OR coalesce(p_body->>'weight','1') !~ '^[0-9]{1,2}([.][0-9]{1,2})?$' OR coalesce((p_body->>'weight')::numeric,1)<=0
   OR (coalesce(p_body->>'format','competition')='competition' AND (coalesce((p_body->>'weight')::numeric,1)<>1 OR p_body->>'other' IS NOT NULL))
   OR (p_body->>'other' IS NOT NULL AND p_body->>'other' !~ '^[0-9]{1,4}([.][0-9]{1,2})?$')
   OR (p_body->>'cutoff' IS NOT NULL AND (p_body->>'cutoff' !~ '^[0-9]{1,4}([.][0-9]{1,2})?$'
     OR length(btrim(coalesce(p_body->>'benchmark',''))) NOT BETWEEN 1 AND 400 OR length(btrim(coalesce(p_body->>'rules',''))) NOT BETWEEN 1 AND 400))
   OR (p_body->>'due' IS NOT NULL AND (p_body->>'due' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' OR (p_body->>'due')::date IS NULL))
  THEN RAISE EXCEPTION 'Kiểm tra phiên bản đề, hệ số, nguồn và điều kiện áp dụng mốc điểm.' USING ERRCODE='22023'; END IF;
  library:=(p_body->>'library_id')::uuid;
  settings:=jsonb_strip_nulls(jsonb_build_object('format',p_body->>'format','weight',(p_body->>'weight')::numeric,
   'other',(p_body->>'other')::numeric,'due',p_body->>'due','cutoff',(p_body->>'cutoff')::numeric,
   'benchmark',CASE WHEN p_body->>'cutoff' IS NOT NULL THEN btrim(p_body->>'benchmark') END,
   'rules',CASE WHEN p_body->>'cutoff' IS NOT NULL THEN btrim(p_body->>'rules') END));

  -- Independent point groups may reuse a skill. All prerequisites must be met.
  FOR part IN SELECT * FROM jsonb_array_elements(p_body->'parts') LOOP
   course:=part->>'code';
   IF course IS NULL OR length(coalesce(part->>'name',''))>120
    OR coalesce(part->>'points','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' OR (part->>'points')::numeric<=0
    OR coalesce(part->>'target','') NOT IN ('800','1000','1200','1500','1800','2000')
    OR jsonb_typeof(coalesce(part->'requires','[]')) IS DISTINCT FROM 'array' OR jsonb_array_length(coalesce(part->'requires','[]'))>43
   THEN RAISE EXCEPTION 'Kiểm tra điểm và mức yêu cầu từng phần.' USING ERRCODE='22023'; END IF;
   skills:=ARRAY(SELECT jsonb_array_elements_text(coalesce(part->'requires','[]')));
   IF course='' AND cardinality(skills)>0 THEN RAISE EXCEPTION 'Thiếu chủ đề chính.' USING ERRCODE='22023'; END IF;
   IF course<>'' THEN skills:=array_prepend(course,skills); END IF;
   IF cardinality(skills)<>(SELECT count(DISTINCT s) FROM unnest(skills) s) OR EXISTS(SELECT FROM unnest(skills) s
    WHERE s !~ '^(A0[1-9]|B(0[1-9]|1[0-5])|C(0[1-9]|1[0-3])|D0[1-7])$')
   THEN RAISE EXCEPTION 'Chủ đề lặp hoặc không hợp lệ trong một phần.' USING ERRCODE='22023'; END IF;
   absent:=cardinality(skills)=0; effort:=0; weak:='{}';
   IF absent THEN unclassified:=unclassified+1; END IF;
   FOREACH skill IN ARRAY skills LOOP
    SELECT * INTO topic FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='topic' AND ref=skill ORDER BY revision DESC LIMIT 1;
    status:=NULL;
    IF topic.published AND topic.body->>'taught'='true' AND topic.body->>'target'=part->>'target' THEN
     SELECT CASE WHEN published AND body->>'topic_revision'=topic.revision::text THEN body->>'level' END INTO status
     FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='assessment' AND student_id=p_student AND ref=skill ORDER BY revision DESC LIMIT 1;
    END IF;
    key:=skill||':'||(part->>'target');
    IF NOT key=ANY(seen) THEN
     seen:=array_append(seen,key);
     IF status IN ('solid','master') THEN mastered:=mastered+1; END IF;
    END IF;
    IF status IS NULL OR status='unknown' THEN absent:=true; END IF;
    IF status IS NULL OR status NOT IN ('solid','master') THEN
     weak:=array_append(weak,skill); effort:=effort+CASE WHEN status='growing' THEN 1 ELSE 2 END;
    END IF;
   END LOOP;
   points:=points+(part->>'points')::numeric;
   IF absent THEN missing:=missing+(part->>'points')::numeric;
   ELSIF effort=0 THEN credited:=credited+(part->>'points')::numeric; END IF;
   checks:=checks||jsonb_build_array(jsonb_build_object('status',CASE WHEN absent THEN 'unknown' WHEN effort=0 THEN 'ready' ELSE 'practice' END,'weak',weak,'effort',effort));
   rows:=rows||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('code',course,'target',(part->>'target')::integer,
    'points',(part->>'points')::numeric,'name',nullif(btrim(part->>'name'),''),'requires',nullif(part->'requires','[]'::jsonb))));
  END LOOP;
  IF coalesce(p_body->>'format','competition')='competition' AND (p_body->>'cutoff')::numeric>points THEN
   RAISE EXCEPTION 'Mốc giải vượt tổng điểm đề.' USING ERRCODE='22023';
  END IF;
  p_body:=settings||jsonb_build_object('school',p_body->>'school','exam',p_body->>'exam','year',(p_body->>'year')::integer,'source',p_body->>'source',
    'version',p_body->>'version','note',p_body->>'note','parts',rows,'total',points,'unknown',missing,'credited',CASE WHEN missing<points THEN credited END,
    'checks',checks,'mastered',mastered,'requirements',cardinality(seen)+unclassified);
  IF library IS NOT NULL THEN
   SELECT body INTO spec FROM csat_internal.exam_specs WHERE id=library AND active AND (class_id IS NULL OR class_id=p_class) FOR SHARE;
   IF spec IS DISTINCT FROM (p_body-ARRAY['note','total','credited','unknown','checks','mastered','requirements','due','other'])
    THEN RAISE EXCEPTION 'Đề đã ngừng dùng hoặc khác phiên bản đã duyệt.' USING ERRCODE='22023'; END IF;
   p_body:=p_body||jsonb_build_object('library_id',library);
  END IF;
  IF previous.revision IS NOT NULL AND (previous.body-ARRAY['note','total','credited','unknown','checks','mastered','requirements','due','other'])
   IS DISTINCT FROM (p_body-ARRAY['note','total','credited','unknown','checks','mastered','requirements','due','other'])
  THEN RAISE EXCEPTION 'Hãy tạo phiên bản mới khi thay đề.' USING ERRCODE='22023'; END IF;
 END IF;
 INSERT INTO csat_internal.learning_progress(class_id,student_id,kind,ref,revision,published,body,actor)
 VALUES(p_class,p_student,p_kind,p_ref,p_revision+1,p_publish,p_body,auth.uid());
 RETURN p_revision+1;
END $$;


DO $$ DECLARE d text; anchor text:=$a$'level',e.body->>'level','reason'$a$; BEGIN
 d:=pg_get_functiondef('public.learning_progress_view(uuid,uuid)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected assessment history'; END IF;
 d:=replace(d,'WHERE NOT family OR (x.published AND', $a$WHERE NOT family OR (x.published AND
   (x.kind<>'exam' OR x.body->>'library_id' IS NULL OR EXISTS(SELECT FROM csat_internal.exam_specs spec WHERE spec.id::text=x.body->>'library_id' AND spec.active)) AND$a$);
 IF strpos(d,'spec.active')=0 THEN RAISE EXCEPTION 'Unexpected exam visibility'; END IF;
 d:=replace(d,$a$'body',x.body,$a$,$a$'body',CASE WHEN x.kind='topic' AND seq.position IS NOT NULL THEN x.body||jsonb_build_object('position',seq.position) ELSE x.body END,$a$);
 d:=replace(d,'ORDER BY x.class_name,x.kind,x.ref','ORDER BY x.class_name,x.kind,seq.position NULLS LAST,x.ref');
 d:=replace(d,'FROM latest x WHERE','FROM latest x LEFT JOIN csat_internal.learning_order seq ON x.kind=''topic'' AND seq.class_id=x.class_id AND seq.ref=x.ref WHERE');
 IF strpos(d,'seq.position NULLS LAST')=0 THEN RAISE EXCEPTION 'Unexpected topic view'; END IF;
 EXECUTE replace(d,anchor,$a$'level',e.body->>'level','mark',e.body->'mark','reason'$a$);
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_50');
NOTIFY pgrst,'reload schema';
COMMIT;
