BEGIN;

-- Drafts never replace the latest published revision. Scope keys use the
-- student id or the class id (with an explicit prefix for the class).
CREATE TABLE csat_internal.tutor_publications (
 class_id uuid NOT NULL REFERENCES public.classes(class_id) ON DELETE CASCADE,
 actor uuid NOT NULL, scope text NOT NULL, version integer NOT NULL DEFAULT 0,
 changes jsonb NOT NULL DEFAULT '[]', PRIMARY KEY(class_id,actor,scope)
);
ALTER TABLE csat_internal.tutor_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.tutor_publications FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.tutor_publication(p_class uuid,p_student uuid,p_action text,p_version integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 who uuid:=auth.uid(); scope_key text:=coalesce(p_student::text,'class');
 changeset jsonb; v integer; item jsonb; preview jsonb; roster jsonb; course text;
 source jsonb; dest uuid; list jsonb; topics jsonb;
BEGIN
 IF who IS NULL OR public.is_current_class_tutor(p_class) IS NOT TRUE THEN
  RAISE EXCEPTION 'Bạn không phụ trách lớp này.' USING ERRCODE='42501';
 END IF;
 SELECT name INTO course FROM public.classes WHERE class_id=p_class AND status='active' FOR UPDATE;
 IF NOT FOUND OR public.is_current_class_tutor(p_class) IS NOT TRUE THEN
  RAISE EXCEPTION 'Lớp không còn hoạt động hoặc đã đổi gia sư.' USING ERRCODE='42501';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.student_id,'name',s.name) ORDER BY s.name,s.student_id),'[]')
 INTO roster FROM public.class_students cs JOIN public.students s USING(student_id)
 WHERE cs.class_id=p_class AND cs.status='active' AND s.is_deleted IS NOT TRUE;
 IF p_student IS NOT NULL AND NOT roster @> jsonb_build_array(jsonb_build_object('id',p_student)) THEN
  RAISE EXCEPTION 'Học sinh không thuộc lớp.' USING ERRCODE='42501';
 END IF;
 SELECT changes,version INTO changeset,v FROM csat_internal.tutor_publications
 WHERE class_id=p_class AND actor=who AND scope=scope_key;
 v:=coalesce(v,0); changeset:=coalesce(changeset,'[]');
 IF p_action='read' THEN
  IF p_student IS NULL THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('kind','topic','class_id',p_class,'class_name',course,'ref',t.ref,
    'published',t.published,'revision',t.revision,'body',t.body||jsonb_strip_nulls(jsonb_build_object('position',o.position)))
    ORDER BY o.position NULLS LAST,t.ref),'[]') INTO topics
   FROM (SELECT DISTINCT ON (ref) * FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='topic' ORDER BY ref,revision DESC)t
   LEFT JOIN csat_internal.learning_order o ON o.class_id=p_class AND o.ref=t.ref;
  ELSE
   topics:=public.learning_progress_view(p_student,p_class)->'entries';
  END IF;
  RETURN jsonb_build_object('roster',roster,'course',course,'version',v,'changes',changeset,'entries',topics);
 END IF;
 IF p_version IS DISTINCT FROM v THEN
  RAISE EXCEPTION 'Bản nháp đã thay đổi ở cửa sổ khác. Hãy tải lại.' USING ERRCODE='40001';
 END IF;
 IF p_action='copy' AND p_student IS NOT NULL THEN
  IF jsonb_typeof(p_payload->'to') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'to') NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Chọn học sinh nhận mục tiêu.' USING ERRCODE='22023';
  END IF;
  SELECT body INTO source FROM (SELECT body,published,revision FROM csat_internal.learning_progress
    WHERE class_id=p_class AND student_id=p_student AND kind='exam' AND ref=p_payload->>'ref' ORDER BY revision DESC LIMIT 1) e
    WHERE e.published AND e.revision=(p_payload->>'revision')::int;
  IF source IS NULL THEN RAISE EXCEPTION 'Cần chọn mục tiêu đã công bố còn hiệu lực.' USING ERRCODE='40001'; END IF;
  source:=(source-ARRAY['other','note','total','credited','checks','unknown','mastered','requirements'])||jsonb_build_object('note','');
  FOR dest IN SELECT DISTINCT x::uuid FROM jsonb_array_elements_text(p_payload->'to') x LOOP
    IF dest IS NULL OR dest=p_student OR NOT roster @> jsonb_build_array(jsonb_build_object('id',dest)) THEN
      RAISE EXCEPTION 'Học sinh nhận phải là bạn khác cùng lớp.' USING ERRCODE='42501';
    END IF;
    SELECT changes INTO list FROM csat_internal.tutor_publications WHERE class_id=p_class AND actor=who AND scope=dest::text;
    list:=coalesce(list,'[]');
    IF jsonb_array_length(list)>=80 OR EXISTS(SELECT FROM jsonb_array_elements(list) d WHERE d->>'kind'='exam'
      AND d->'body'->'parts'=source->'parts' AND d->'body'->'school'=source->'school' AND d->'body'->'exam'=source->'exam' AND d->'body'->'year'=source->'year' AND d->'body'->'version'=source->'version') THEN
      RAISE EXCEPTION 'Đã có bản nháp tương ứng hoặc vượt giới hạn.' USING ERRCODE='40001';
    END IF;
    list:=list||jsonb_build_array(jsonb_build_object('kind','exam','ref',gen_random_uuid(),'revision',0,'published',true,'body',source));
    INSERT INTO csat_internal.tutor_publications AS t VALUES(p_class,who,dest::text,1,list)
    ON CONFLICT(class_id,actor,scope) DO UPDATE SET changes=excluded.changes,version=t.version+1;
  END LOOP;
  RETURN jsonb_build_object('version',v);
 ELSIF p_action='draft' THEN
  IF jsonb_typeof(p_payload) IS DISTINCT FROM 'array' OR octet_length(p_payload::text)>250000 OR jsonb_array_length(p_payload)>80
   OR EXISTS(SELECT FROM jsonb_array_elements(p_payload) x WHERE (CASE WHEN p_student IS NULL THEN x->>'kind'='topic' ELSE x->>'kind' IN ('assessment','exam') END) IS NOT TRUE
    OR jsonb_typeof(x->'body') IS DISTINCT FROM 'object' OR jsonb_typeof(x->'published') IS DISTINCT FROM 'boolean'
    OR coalesce(x->>'revision','') !~ '^[0-9]{1,9}$' OR coalesce(x->>'ref','')='' OR octet_length(x::text)>18000)
   OR EXISTS(SELECT FROM jsonb_array_elements(p_payload)x GROUP BY x->>'kind',x->>'ref' HAVING count(*)>1)
  THEN RAISE EXCEPTION 'Nội dung nháp không hợp lệ.' USING ERRCODE='22023'; END IF;
  changeset:=p_payload;
 ELSIF p_action IN ('preview','publish') THEN
  IF p_action='publish' AND changeset='[]' THEN RAISE EXCEPTION 'Chưa có thay đổi.' USING ERRCODE='22023'; END IF;
  BEGIN
   FOR item IN SELECT value FROM jsonb_array_elements(changeset) ORDER BY value->>'kind' LOOP
    PERFORM public.record_learning_progress(p_class,p_student,item->>'kind',item->>'ref',(item->>'revision')::int,
      (item->>'published')::boolean,item->'body');
   END LOOP;
   IF p_action='preview' THEN
    IF p_student IS NULL THEN RAISE EXCEPTION 'Chọn học sinh để xem trước.' USING ERRCODE='22023'; END IF;
    preview:=public.learning_progress_view(p_student,p_class);
    -- Return the computed projection, rolling all simulated changes back.
    RAISE SQLSTATE 'ZP001';
   END IF;
  EXCEPTION WHEN SQLSTATE 'ZP001' THEN RETURN preview; END;
  changeset:='[]';
 ELSE RAISE EXCEPTION 'Thao tác không hợp lệ.' USING ERRCODE='22023';
 END IF;
 INSERT INTO csat_internal.tutor_publications VALUES(p_class,who,scope_key,v+1,changeset)
 ON CONFLICT(class_id,actor,scope) DO UPDATE SET changes=excluded.changes,version=excluded.version;
 RETURN jsonb_build_object('version',v+1);
END $$;
REVOKE ALL ON FUNCTION public.tutor_publication(uuid,uuid,text,integer,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tutor_publication(uuid,uuid,text,integer,jsonb) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261221_64');
NOTIFY pgrst,'reload schema';
COMMIT;
