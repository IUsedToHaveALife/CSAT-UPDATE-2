BEGIN;
SET LOCAL lock_timeout='5s';

-- Remove the exceptions added in 70 and 71, keeping subsequent revisions intact.
DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.course_progress(uuid,jsonb)'::regprocedure);
 d:=regexp_replace(d,' IF NOT admin AND NOT lead_teacher AND sid IS NOT NULL.*?AND NOT cover THEN',' IF NOT admin AND NOT lead_teacher THEN');
 d:=replace(d,' cover boolean:=false;','');
 d:=regexp_replace(d,' IF cover AND .*?  RETURN doc\|\|jsonb_build_object\(''admin''', E' IF op=''read'' THEN\n  RETURN doc||jsonb_build_object(''admin''');
 IF strpos(d,'cover')<>0 OR strpos(d,'IF NOT admin AND NOT lead_teacher THEN')=0 THEN
   RAISE EXCEPTION 'Unexpected course_progress definition';
 END IF;
 EXECUTE d;

 d:=pg_get_functiondef('public.lesson_content(uuid,jsonb)'::regprocedure);
 IF strpos(d,' OR csat_internal.is_cover(s)')=0 THEN RAISE EXCEPTION 'Unexpected lesson_content definition'; END IF;
 EXECUTE replace(d,' OR csat_internal.is_cover(s)','');
 d:=pg_get_functiondef('public.take_attendance_safe(uuid,jsonb)'::regprocedure);
 IF strpos(d,' AND NOT csat_internal.is_cover(s)')=0 THEN RAISE EXCEPTION 'Unexpected attendance definition'; END IF;
 EXECUTE replace(d,' AND NOT csat_internal.is_cover(s)','');
END $$;
DROP FUNCTION csat_internal.is_cover(public.sessions);

-- Existing local fixtures only. Preserve completed sessions, locked periods and audit data.
DO $$
BEGIN
 IF to_regclass('csat_internal.cover') IS NOT NULL THEN
  IF to_regclass('csat_internal.student_edges') IS NOT NULL THEN
   CREATE OR REPLACE VIEW csat_internal.oj_edges AS SELECT * FROM csat_internal.student_edges;
  END IF;
  UPDATE public.sessions s SET tutor_id_snapshot=csat_internal.tutor_on(s.class_id,s.date)
  FROM csat_internal.cover x WHERE s.session_id=x.sid AND s.tutor_id_snapshot=x.tutor
   AND s.status='scheduled' AND s.billing_period IS NULL
   AND s.date+s.end_time > (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')
   AND NOT EXISTS(SELECT FROM public.session_attendance a WHERE a.session_id=s.session_id);
  ALTER TABLE csat_internal.cover RENAME TO retired_cover;
 END IF;
END $$;
ALTER TABLE csat_internal.handoff_notes RENAME TO retired_handoff_notes;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270101_75');
NOTIFY pgrst,'reload schema';
COMMIT;
