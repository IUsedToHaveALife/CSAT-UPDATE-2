BEGIN;

-- Keep the existing locking, audit, revision and curriculum snapshot logic for admins.
DO $migration$
DECLARE
  definition text;
  anchor text;
BEGIN
  definition := pg_get_functiondef('public.admin_set_class_program(uuid,text,integer,text)'::regprocedure);
  anchor := 'IF public.is_admin() IS NOT TRUE AND public.current_tutor_id() IS NULL THEN';
  IF strpos(definition,anchor)=0 THEN RAISE EXCEPTION 'Unexpected class program guard'; END IF;
  EXECUTE replace(definition,anchor,'IF public.is_admin() IS NOT TRUE THEN');

  definition := pg_get_functiondef('public.save_learning_record(uuid,text,uuid,uuid,integer,jsonb,boolean)'::regprocedure);
  anchor := ' IF p_kind NOT IN (''class'',''student'',''session'')';
  IF strpos(definition,anchor)=0 THEN RAISE EXCEPTION 'Unexpected learning record guard'; END IF;
  EXECUTE replace(definition,anchor,$guard$
 IF public.is_admin() IS NOT TRUE THEN
   IF public.is_current_class_tutor(p_class_id) IS NOT TRUE OR p_kind IS DISTINCT FROM 'session'
     OR p_body ?| ARRAY['curriculum','source_parts','source_snapshot']
     OR coalesce(p_body->>'program',p_body->>'template_id',p_body->>'format',p_body->>'stage_index') IS NOT NULL
     OR coalesce(p_body->>'goal','')<>'' OR coalesce(p_body->>'next_step','')<>''
     OR p_body->'focus_tags' IS DISTINCT FROM '[]'::jsonb THEN
     RAISE EXCEPTION 'Gia sư chỉ được cập nhật nội dung buổi học.' USING ERRCODE='42501';
   END IF;
   PERFORM 1 FROM public.sessions WHERE class_id=p_class_id AND session_id=p_session_id AND status<>'cancelled' FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Buổi học đã hủy hoặc không thuộc lớp.' USING ERRCODE='42501'; END IF;
 END IF;
$guard$ || anchor);
END $migration$;

INSERT INTO csat_internal.schema_migrations(version) VALUES ('20261221_63');
NOTIFY pgrst,'reload schema';
COMMIT;
