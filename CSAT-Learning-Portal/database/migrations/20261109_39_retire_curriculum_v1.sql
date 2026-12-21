-- One-time retirement authorised after the Portal fresh start. V2 rows are immutable.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_38') THEN RAISE EXCEPTION 'Apply 38 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_39') THEN RAISE EXCEPTION 'Migration 39 already applied'; END IF;
END $$;
LOCK TABLE public.learning_templates,public.learning_defaults,public.learning_records,public.learning_history,csat_internal.curriculum_migration_snapshots IN ACCESS EXCLUSIVE MODE;
DO $$ DECLARE old_template record; BEGIN
 IF (SELECT count(*) FROM public.learning_templates WHERE program IN ('basic','advanced') AND version=2)<>2 THEN
  RAISE EXCEPTION 'Both approved V2 templates are required'; END IF;
 IF (SELECT count(*) FROM public.learning_defaults d JOIN public.learning_templates t USING(template_id) WHERE t.version=2 AND t.program=d.program AND t.program IN ('basic','advanced'))<>2 THEN
  RAISE EXCEPTION 'Defaults must already reference V2'; END IF;
 FOR old_template IN SELECT template_id FROM public.learning_templates WHERE program IN ('basic','advanced') AND version=1 LOOP
  IF EXISTS(SELECT FROM public.learning_defaults WHERE template_id=old_template.template_id)
   OR EXISTS(SELECT FROM public.learning_records r WHERE strpos(to_jsonb(r)::text,old_template.template_id::text)>0)
   OR EXISTS(SELECT FROM public.learning_history h WHERE strpos(to_jsonb(h)::text,old_template.template_id::text)>0)
   OR EXISTS(SELECT FROM csat_internal.curriculum_migration_snapshots s WHERE strpos(to_jsonb(s)::text,old_template.template_id::text)>0) THEN
   RAISE EXCEPTION 'V1 is still referenced; preserve history and review before retirement';
  END IF;
 END LOOP;
 IF NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.learning_templates'::regclass AND tgname='immutable_template'
  AND tgfoid='csat_internal.immutable_record()'::regprocedure AND tgenabled='O' AND tgtype=27) THEN
  RAISE EXCEPTION 'Unexpected template immutability guard'; END IF;
END $$;
-- Temporarily replace only this table trigger inside the locked transaction.
-- There is no caller-controlled flag or lasting deletion exception.
DROP TRIGGER immutable_template ON public.learning_templates;
DELETE FROM public.learning_templates WHERE program IN ('basic','advanced') AND version=1;
CREATE TRIGGER immutable_template BEFORE UPDATE OR DELETE ON public.learning_templates
 FOR EACH ROW EXECUTE FUNCTION csat_internal.immutable_record();
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261109_39');
NOTIFY pgrst,'reload schema';
COMMIT;
