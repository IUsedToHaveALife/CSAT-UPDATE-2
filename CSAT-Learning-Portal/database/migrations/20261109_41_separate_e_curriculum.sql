-- Keep E separate on classification changes as well as creation/writes.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_40') THEN RAISE EXCEPTION 'Apply 40 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_41') THEN RAISE EXCEPTION 'Migration 41 already applied'; END IF;
END $$;
DO $$ DECLARE d text; anchor text:=' IF c.program_revision IS DISTINCT FROM p_revision'; BEGIN
 d:=pg_get_functiondef('public.admin_set_class_program(uuid,text,integer,text)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected class classification guard'; END IF;
 d:=replace(d,anchor,$a$ IF p_code='E' AND EXISTS(SELECT FROM public.learning_records r WHERE r.class_id=p_class_id AND r.kind='class' AND
  (r.draft->>'template_id' IS NOT NULL OR r.published->>'template_id' IS NOT NULL OR
   r.draft ? 'source_parts' OR r.published ? 'source_parts' OR r.draft ? 'source_snapshot' OR r.published ? 'source_snapshot')) THEN
  RAISE EXCEPTION 'E có lộ trình riêng. Gỡ nguồn A/B/C ở bản nháp và công bố nội dung riêng trước khi đổi sang E.' USING ERRCODE='22023'; END IF;
 IF c.program_revision IS DISTINCT FROM p_revision$a$);
 EXECUTE d;
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261109_41');
NOTIFY pgrst,'reload schema';
COMMIT;
