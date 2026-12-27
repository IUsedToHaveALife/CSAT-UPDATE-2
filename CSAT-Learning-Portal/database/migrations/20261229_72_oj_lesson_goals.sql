BEGIN;
SET LOCAL lock_timeout='5s';
-- Keep the old approvals for audit. Only OJ's published snapshot drives prefill.
ALTER TABLE csat_internal.lesson_goals RENAME TO portal_lesson_goals_archive;
CREATE TABLE csat_internal.oj_lesson_goals(
 code text PRIMARY KEY REFERENCES csat_internal.lesson_names,
 topics text[] NOT NULL, review text[] NOT NULL,
 CHECK (NOT topics && review)
);
REVOKE ALL ON csat_internal.oj_lesson_goals FROM PUBLIC,anon,authenticated,service_role;

-- Called by the local worker only after checking the OJ instance and full response.
CREATE FUNCTION csat_internal.replace_oj_goals(snapshot jsonb) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF snapshot->'complete' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(snapshot->'lessons') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Thiếu danh sách kiến thức OJ.' USING ERRCODE='22023';
 END IF;
 DELETE FROM csat_internal.oj_lesson_goals;
 INSERT INTO csat_internal.oj_lesson_goals(code,topics,review)
 SELECT names.code,csat_internal.topic_list(item->'topics'),csat_internal.topic_list(item->'review')
 FROM jsonb_array_elements(snapshot->'lessons') item
 JOIN csat_internal.lesson_names names ON names.code=item->>'code';
END $$;
REVOKE ALL ON FUNCTION csat_internal.replace_oj_goals(jsonb) FROM PUBLIC,anon,authenticated,service_role;

DO $$
DECLARE d text; start_pos int; end_pos int;
BEGIN
 d:=pg_get_functiondef('csat_internal.course_state(csat_internal.class_courses)'::regprocedure);
 IF strpos(d,'csat_internal.lesson_goals WHERE code=k.key')=0 THEN RAISE EXCEPTION 'Unexpected course goals'; END IF;
 d:=replace(d,'csat_internal.lesson_goals WHERE code=k.key','csat_internal.oj_lesson_goals WHERE code=k.key');
 EXECUTE replace(d,' goals,w.payload',' goals,coalesce((SELECT review FROM csat_internal.oj_lesson_goals WHERE code=k.key),''{}'') review,w.payload');

 d:=pg_get_functiondef('public.lesson_content(uuid,jsonb)'::regprocedure);
 start_pos:=strpos(d,'IF p_input->>''action''=''goals'' THEN');
 end_pos:=strpos(d,'SELECT * INTO s FROM public.sessions');
 IF start_pos=0 OR end_pos<=start_pos THEN RAISE EXCEPTION 'Unexpected lesson content'; END IF;
 d:=left(d,start_pos-1)||$read$
 IF coalesce(p_input->>'action','read')<>'read' THEN
  RAISE EXCEPTION 'Duyệt kiến thức tại kho giáo trình CSATOJ.' USING ERRCODE='42501';
 END IF;
 $read$||substr(d,end_pos);
 EXECUTE replace(d,'''goals'',i->''goals''','''goals'',i->''goals'',''review'',i->''review''');
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261229_72');
NOTIFY pgrst,'reload schema';
COMMIT;
