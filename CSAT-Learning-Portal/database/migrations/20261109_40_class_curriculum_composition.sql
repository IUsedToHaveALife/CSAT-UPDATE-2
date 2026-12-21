-- Approved A/B/C combinations and pinned class-owned snapshots; E stays separate.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_39') THEN RAISE EXCEPTION 'Apply 39 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_40') THEN RAISE EXCEPTION 'Migration 40 already applied'; END IF;
END $$;
ALTER TABLE public.classes DROP CONSTRAINT classes_program_code_check;
ALTER TABLE public.classes ADD CONSTRAINT classes_program_code_check CHECK(program_code IN ('A','B','AB','C','AC','BC','ABC','E','K','PREVOI'));
-- PREVOI remains readable in historical data, but is no longer a new classification.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.admin_set_class_program(uuid,text,integer,text)'::regprocedure);
 IF strpos(d,'''A'',''B'',''AB'',''C'',''E'',''PREVOI'',''K''')=0 THEN RAISE EXCEPTION 'Unexpected classification function'; END IF;
 EXECUTE replace(d,'''A'',''B'',''AB'',''C'',''E'',''PREVOI'',''K''','''A'',''B'',''AB'',''C'',''AC'',''BC'',''ABC'',''E'',''K''');
END $$;
CREATE FUNCTION csat_internal.compose_curriculum(parts jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE code text; t public.learning_templates; stages jsonb:='[]'; sources jsonb:='[]'; picked jsonb;
BEGIN
 IF jsonb_typeof(parts) IS DISTINCT FROM 'array' OR jsonb_array_length(parts) NOT BETWEEN 1 AND 3
  OR EXISTS(SELECT FROM jsonb_array_elements(parts) x WHERE jsonb_typeof(x)<>'string' OR x#>>'{}' NOT IN ('A','B','C'))
  OR (SELECT count(DISTINCT x) FROM jsonb_array_elements(parts) x)<>jsonb_array_length(parts) THEN
  RAISE EXCEPTION 'Chỉ chọn mỗi nguồn A, B, C một lần.' USING ERRCODE='22023'; END IF;
 FOR code IN SELECT jsonb_array_elements_text(parts) ORDER BY 1 LOOP
  SELECT lt.* INTO t FROM public.learning_templates lt JOIN public.learning_defaults d USING(template_id)
   WHERE d.program=CASE WHEN code='C' THEN 'advanced' ELSE 'basic' END;
  IF NOT FOUND OR t.version<>2 THEN RAISE EXCEPTION 'Nguồn giáo trình V2 chưa sẵn sàng.' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(s ORDER BY n),'[]') INTO picked FROM jsonb_array_elements(t.stages) WITH ORDINALITY x(s,n)
   WHERE s->>'part'=CASE WHEN code='C' THEN 'CD' ELSE code END;
  IF jsonb_array_length(picked)=0 THEN RAISE EXCEPTION 'Nguồn thiếu nội dung.' USING ERRCODE='22023'; END IF;
  stages:=stages||picked;
  sources:=sources||jsonb_build_array(jsonb_build_object('part',code,'template_id',t.template_id,'version',t.version));
 END LOOP;
 RETURN jsonb_build_object('template_id',gen_random_uuid(),'version',2,'program','custom',
  'title','CSAT · '||(SELECT string_agg(x,' + ' ORDER BY x) FROM jsonb_array_elements_text(parts) x),
  'source','Phối từ giáo trình CSAT V2 đã duyệt; giữ nguồn và nội dung tại thời điểm chọn.',
  'stages',stages,'sources',sources);
END $$;
REVOKE ALL ON FUNCTION csat_internal.compose_curriculum(jsonb) FROM PUBLIC,anon,authenticated,service_role;
ALTER FUNCTION csat_internal.valid_learning_body(jsonb,text) RENAME TO valid_learning_body_before_composition;
CREATE FUNCTION csat_internal.valid_learning_body(b jsonb,k text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
 IF b ? 'source_parts' OR b ? 'source_snapshot' THEN
  IF k<>'class' OR b->>'program' IS DISTINCT FROM 'custom' OR b->>'template_id' IS NOT NULL
   OR jsonb_typeof(b->'source_parts') IS DISTINCT FROM 'array' OR jsonb_array_length(b->'source_parts') NOT BETWEEN 1 AND 3
   OR EXISTS(SELECT FROM jsonb_array_elements(b->'source_parts') x WHERE jsonb_typeof(x)<>'string' OR x#>>'{}' NOT IN ('A','B','C'))
   OR (SELECT count(DISTINCT x) FROM jsonb_array_elements(b->'source_parts') x)<>jsonb_array_length(b->'source_parts') THEN RETURN false; END IF;
 END IF;
 RETURN csat_internal.valid_learning_body_before_composition(b-ARRAY['source_parts','source_snapshot'],k);
END $$;
REVOKE ALL ON FUNCTION csat_internal.valid_learning_body(jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
DO $$ DECLARE d text; anchor text:=' IF NOT csat_internal.valid_learning_body(p_body,p_kind)'; BEGIN
 d:=pg_get_functiondef('public.save_learning_record(uuid,text,uuid,uuid,integer,jsonb,boolean)'::regprocedure);
 IF strpos(d,anchor)=0 OR strpos(d,$a$  ELSIF p_body ? 'curriculum' THEN$a$)=0 THEN RAISE EXCEPTION 'Unexpected learning writer'; END IF;
 d:=replace(d,anchor,$a$ IF p_kind='class' THEN
  IF EXISTS(SELECT FROM public.classes WHERE class_id=p_class_id AND program_code='E') AND (p_body ? 'source_parts' OR p_body->>'template_id' IS NOT NULL) THEN
   RAISE EXCEPTION 'E có lộ trình riêng, không gộp nguồn A/B/C.' USING ERRCODE='22023'; END IF;
  IF p_body ? 'source_parts' THEN
   IF NOT csat_internal.valid_learning_body(p_body,p_kind) THEN RAISE EXCEPTION 'Nguồn nội dung không hợp lệ.' USING ERRCODE='22023'; END IF;
   p_body:=jsonb_set(p_body,'{source_parts}',(SELECT jsonb_agg(x ORDER BY x) FROM jsonb_array_elements(p_body->'source_parts') x));
   SELECT * INTO r FROM public.learning_records WHERE class_id=p_class_id AND kind='class' FOR UPDATE;
   -- Preserve the stored snapshot even if a future default changes. Never trust a posted snapshot.
   IF r.draft->'source_parts'=p_body->'source_parts' AND r.draft ? 'source_snapshot' THEN
    p_body:=jsonb_set(p_body,'{source_snapshot}',r.draft->'source_snapshot');
   ELSE p_body:=jsonb_set(p_body,'{source_snapshot}',csat_internal.compose_curriculum(p_body->'source_parts')); END IF;
  ELSIF p_body ? 'source_snapshot' THEN RAISE EXCEPTION 'Chọn nguồn cho bản phối.' USING ERRCODE='22023'; END IF;
 END IF;
 IF NOT csat_internal.valid_learning_body(p_body,p_kind)$a$);
 d:=replace(d,$a$  ELSIF p_body ? 'curriculum' THEN$a$,$a$  ELSIF p_body ? 'source_snapshot' THEN
   PERFORM csat_internal.validate_curriculum(p_body->'source_snapshot'->'stages',p_body,p_publish);
  ELSIF p_body ? 'curriculum' THEN$a$);
 EXECUTE d;
END $$;
-- New combinations reuse the established atomic class creation and publication flow.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.create_class_with_learning(jsonb,uuid)'::regprocedure);
 IF strpos(d,'''A'',''B'',''AB'',''C'',''E'',''PREVOI'',''K''')=0 OR strpos(d,'PERFORM public.save_learning_record')=0 THEN RAISE EXCEPTION 'Unexpected class creator'; END IF;
 d:=replace(d,'''A'',''B'',''AB'',''C'',''E'',''PREVOI'',''K''','''A'',''B'',''AB'',''C'',''AC'',''BC'',''ABC'',''E'',''K''');
 d:=replace(d,$a$WHEN 'E' THEN 'Lớp E'$a$,$a$WHEN 'AC' THEN 'Lớp A+C' WHEN 'BC' THEN 'Lớp B+C' WHEN 'ABC' THEN 'Lớp A+B+C' WHEN 'E' THEN 'Lớp E'$a$);
 d:=replace(d,' result:=csat_internal.manage_class_core',$a$ IF code='E' AND p_data ? 'source_parts' THEN RAISE EXCEPTION 'E không gộp nguồn A/B/C.' USING ERRCODE='22023'; END IF;
 result:=csat_internal.manage_class_core$a$);
 d:=replace(d,'  PERFORM public.save_learning_record',$a$  IF code IN ('AC','BC','ABC') OR (code='K' AND p_data ? 'source_parts' AND p_data->'source_parts'<>'[]'::jsonb) THEN
   b:=b||jsonb_build_object('source_parts',CASE code WHEN 'AC' THEN '["A","C"]'::jsonb WHEN 'BC' THEN '["B","C"]'::jsonb WHEN 'ABC' THEN '["A","B","C"]'::jsonb ELSE p_data->'source_parts' END,
    'curriculum',jsonb_build_object('parts','["A","B"]'::jsonb,'excluded_stage_ids','[]'::jsonb,'excluded_topic_codes','[]'::jsonb,'current_stage_id',NULL));
  END IF;
  PERFORM public.save_learning_record$a$);
 d:=replace(d,$a$b,prog IN ('basic','advanced')$a$,$a$b,prog IN ('basic','advanced') OR code IN ('AC','BC','ABC','E') OR b ? 'source_parts'$a$);
 EXECUTE d;
END $$;
-- Parent projections receive the same pinned template as the staff editor.
DO $$ DECLARE d text; anchor text:=$a$(SELECT jsonb_build_object('template_id',t.template_id,'version',t.version,'title',t.title,'program',t.program,'source',t.source,'stages',t.stages) FROM public.learning_templates t WHERE t.template_id=(r.published->>'template_id')::uuid)$a$; BEGIN
 d:=pg_get_functiondef('public.parent_learning_portal(text,uuid,text,integer)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected parent template projection'; END IF;
 EXECUTE replace(d,anchor,'coalesce(r.published->''source_snapshot'','||anchor||')');
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261109_40');
NOTIFY pgrst,'reload schema';
COMMIT;
