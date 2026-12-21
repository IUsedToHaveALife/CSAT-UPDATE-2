BEGIN;
-- Desired bindings are separate from effective grants. Only a verified reply
-- from the judge may populate student_oj_accounts.
CREATE TABLE csat_internal.oj_bindings (
 owner uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('student','tutor','class')),
 target bigint NOT NULL CHECK(target>0), label text NOT NULL, binding uuid NOT NULL DEFAULT gen_random_uuid(),
 legacy integer, actor uuid NOT NULL, instance uuid NOT NULL
);
CREATE UNIQUE INDEX oj_identity_once ON csat_internal.oj_bindings ((kind='class'),target);
CREATE UNIQUE INDEX oj_org_once ON public.oj_class_organizations(organization_id);
CREATE TABLE csat_internal.oj_co_teachers (
 class_id uuid REFERENCES public.classes ON DELETE CASCADE,
 tutor_id uuid REFERENCES public.tutors ON DELETE CASCADE,
 PRIMARY KEY(class_id,tutor_id)
);
CREATE TABLE csat_internal.oj_access_log (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, recorded_at timestamptz DEFAULT clock_timestamp(),
 actor uuid, event text NOT NULL, detail jsonb NOT NULL
);
CREATE VIEW csat_internal.oj_directory AS
 WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today)
 SELECT student_id AS owner, 'student' AS kind, name, coalesce(status='Đang học',false) AND is_deleted IS NOT TRUE AS active
 FROM public.students
 UNION ALL SELECT tutor_id,'tutor',name, coalesce(status='active',false) AND is_deleted IS NOT TRUE
 AND EXISTS(SELECT FROM auth.users u WHERE u.id=t.auth_uid AND (u.banned_until IS NULL OR u.banned_until<=now()))
 FROM public.tutors t
 UNION ALL SELECT class_id,'class',name, coalesce(status='active' AND start_date<=today AND (end_date IS NULL OR end_date>=today),false)
 FROM public.classes, clock;
CREATE VIEW csat_internal.oj_edges AS
 WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today)
 SELECT c.class_id AS org,csat_internal.tutor_on(c.class_id,today) AS person,'primary' AS role
 FROM public.classes c, clock
 UNION ALL SELECT class_id,tutor_id,'secondary' FROM csat_internal.oj_co_teachers
 UNION ALL SELECT cs.class_id,cs.student_id,'student' FROM public.class_students cs,clock
 WHERE cs.status='active' AND EXISTS(SELECT FROM public.class_enrollments e
   WHERE e.student_id=cs.student_id AND e.class_id=cs.class_id
   AND (e.joined_on IS NULL OR e.joined_on<=today) AND e.left_on IS NULL);
REVOKE ALL ON csat_internal.oj_bindings,csat_internal.oj_access_log,csat_internal.oj_co_teachers,
 csat_internal.oj_directory,csat_internal.oj_edges FROM PUBLIC,anon,authenticated;
COMMIT;
