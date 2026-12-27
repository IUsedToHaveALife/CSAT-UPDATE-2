BEGIN;
-- Existing students and enrollments stay intact. manage_class already restricts enrollment to admins.
DROP FUNCTION public.tutor_create_class_student(uuid,jsonb,numeric,uuid);
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270107_81');
NOTIFY pgrst,'reload schema';
COMMIT;
