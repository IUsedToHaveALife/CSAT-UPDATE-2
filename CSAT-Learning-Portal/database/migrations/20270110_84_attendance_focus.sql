BEGIN;
-- Apply attention decisions inside the same transaction as the lesson and its roster.
CREATE FUNCTION csat_internal.save_focus(s public.sessions, marks jsonb, changes jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE change record; teacher uuid:=public.current_tutor_id(); old_value boolean;
BEGIN
 IF changes IS NULL OR changes='[]' THEN RETURN; END IF;
 IF teacher IS NULL OR teacher IS DISTINCT FROM s.tutor_id_snapshot OR NOT public.is_current_class_tutor(s.class_id)
 OR NOT EXISTS(SELECT FROM public.classes c WHERE c.class_id=s.class_id AND c.status='active') THEN
  RAISE EXCEPTION 'Chỉ gia sư chính được ghi nhận.' USING ERRCODE='42501';
 END IF;
 FOR change IN SELECT * FROM jsonb_to_recordset(changes) x(student uuid,distracted boolean,reason text) LOOP
   IF change.distracted IS NULL OR length(trim(coalesce(change.reason,''))) NOT BETWEEN 5 AND 500
   OR NOT EXISTS(SELECT FROM jsonb_array_elements(marks) m WHERE m->>'student_id'=change.student::text
     AND (m->>'status'='attended' OR NOT change.distracted))
   OR NOT EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=change.student) THEN
    RAISE EXCEPTION 'Kiểm tra điểm danh và lý do mất tập trung.' USING ERRCODE='22023';
   END IF;
   SELECT distracted INTO old_value FROM csat_internal.study_decisions WHERE sid=s.session_id AND student=change.student ORDER BY seq DESC LIMIT 1;
   IF coalesce(old_value,false)<>change.distracted THEN
    INSERT INTO csat_internal.study_decisions(sid,student,author,distracted,reason)
    VALUES(s.session_id,change.student,teacher,change.distracted,trim(change.reason));
   END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION csat_internal.save_focus(public.sessions,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
DO $$
DECLARE d text; target text;
BEGIN
 d:=pg_get_functiondef('public.take_attendance_safe(uuid,jsonb)'::regprocedure);
 IF strpos(d,'DECLARE content jsonb;')=0 OR strpos(d,'PERFORM csat_internal.save_lesson(s,content);')=0 THEN RAISE EXCEPTION 'Unexpected attendance'; END IF;
 d:=replace(d,'DECLARE content jsonb;', $sql$DECLARE changes jsonb:=p_attendance_data->'focus'; content jsonb;$sql$);
 EXECUTE replace(d,'PERFORM csat_internal.save_lesson(s,content);','PERFORM csat_internal.save_lesson(s,content); PERFORM csat_internal.save_focus(s,p_attendance_data,changes);');
 d:=pg_get_functiondef('public.session_attendance_roster(uuid)'::regprocedure);
 IF strpos(d,'''roster'',roster')=0 THEN RAISE EXCEPTION 'Unexpected roster'; END IF;
 EXECUTE replace(d,'''roster'',roster',$sql$'roster',roster,'can_focus',
  public.is_current_class_tutor(s.class_id) AND (s.tutor_id_snapshot IS NULL OR s.tutor_id_snapshot=public.current_tutor_id())
   AND EXISTS(SELECT FROM public.classes c WHERE c.class_id=s.class_id AND c.status='active'),
  'focus',
  CASE WHEN s.tutor_id_snapshot=public.current_tutor_id() AND public.is_current_class_tutor(s.class_id) THEN
   ARRAY(SELECT student FROM (SELECT DISTINCT ON(student) student,distracted FROM csat_internal.study_decisions
    WHERE sid=s.session_id ORDER BY student,seq DESC) x WHERE distracted) ELSE ARRAY[]::uuid[] END$sql$);
 FOREACH target IN ARRAY ARRAY['csat_internal.parent_review_overview(uuid)','public.parent_family()'] LOOP
  d:=pg_get_functiondef(target::regprocedure);
  IF strpos(d,'r.summary_done')>0 THEN
   EXECUTE replace(d,'r.summary_done',$sql$coalesce(nullif(r.general_assessment,''),r.summary_done)$sql$);
  END IF;
 END LOOP;
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270110_84');
NOTIFY pgrst,'reload schema';
COMMIT;
