BEGIN;
CREATE TABLE csat_internal.handoff_notes(
 sid uuid PRIMARY KEY REFERENCES public.sessions(session_id) ON DELETE CASCADE,
 author uuid NOT NULL, note text NOT NULL, materials text NOT NULL, updated timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE csat_internal.study_decisions(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, sid uuid NOT NULL REFERENCES public.sessions(session_id),
 student uuid NOT NULL REFERENCES public.students(student_id), author uuid NOT NULL, distracted boolean NOT NULL,
 reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 500), recorded timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX study_decision_latest ON csat_internal.study_decisions(student,sid,seq DESC);
REVOKE ALL ON csat_internal.handoff_notes,csat_internal.study_decisions FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE csat_internal.handoff_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE csat_internal.study_decisions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION csat_internal.study_rooms(p_student uuid,p_class uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
 RETURN (WITH rooms AS MATERIALIZED (
   SELECT c.class_id room,c.name,h.id,h.started,h.code,CASE WHEN h.id IS NOT NULL THEN csat_internal.course_state(h) END doc
   FROM public.class_students_current r JOIN public.classes c USING(class_id)
   LEFT JOIN csat_internal.class_courses h ON h.class_id=c.class_id AND h.closed IS NULL
   WHERE (p_class IS NULL OR p_class=c.class_id) AND r.student_id=p_student AND r.status='active' AND c.status='active'
   AND (h.id IS NOT NULL OR NOT EXISTS(SELECT FROM csat_internal.class_courses old WHERE old.class_id=c.class_id))
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('room',room,'name',name,'course',id,'code',code,'today',today,
  'review',coalesce(doc#>>'{stats,phase}'='review',false),
  'route',(SELECT coalesce(jsonb_agg(jsonb_build_object('state',x->'state','module',x->'module','title',x->'title',
   'goals',x->'goals','num',x->'num','last',(SELECT max(s.date) FROM public.sessions s WHERE x->'sessions' ? s.session_id::text)) ORDER BY ord),'[]')
   FROM jsonb_array_elements(doc->'items') WITH ORDINALITY l(x,ord) WHERE x->>'state' IN ('new','started','done')),
  'lessons',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.session_id,'date',s.date,'present',a.status='attended',
    'distracted',(SELECT distracted FROM csat_internal.study_decisions z WHERE z.student=p_student AND z.sid=s.session_id ORDER BY seq DESC LIMIT 1),
    'everyone',NOT EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE NOT EXISTS(
       SELECT FROM csat_internal.effective_attendance t WHERE t.session_id=s.session_id AND t.student_id=r.student_id AND t.status='attended')))
    ORDER BY s.date,s.start_time,s.session_id),'[]')
   FROM public.sessions s JOIN csat_internal.effective_attendance a USING(session_id)
   WHERE s.class_id=room AND s.status='completed' AND s.date>=greatest(today-62,started)
    AND s.date+s.end_time<=now() AT TIME ZONE 'Asia/Ho_Chi_Minh'
    AND a.student_id=p_student AND (a.status='attended' OR (a.status='absent' AND a.absence_reason='unexcused'))
    AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)
    AND NOT EXISTS(SELECT FROM csat_internal.class_courses old WHERE old.class_id=room AND old.closed IS NOT NULL AND old.snapshot->'sessions' ? s.session_id::text)
    AND NOT EXISTS(SELECT FROM jsonb_array_elements(doc->'sessions') x WHERE x->>'id'=s.session_id::text AND x#>>'{mark,mode}'='outside'))
 ) ORDER BY name,room),'[]') FROM rooms);
END $$;
REVOKE ALL ON FUNCTION csat_internal.study_rooms(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.parent_study(p_student uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF csat_internal.family_access(p_student)->>'state' IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Không có quyền xem hồ sơ.' USING ERRCODE='42501';
 END IF;
 RETURN csat_internal.study_rooms(p_student,NULL);
END $$;
CREATE FUNCTION public.tutor_study(p_student uuid,p_class uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rooms jsonb;
BEGIN
 IF p_class IS NULL OR public.is_current_class_tutor(p_class) IS NOT TRUE THEN
  RAISE EXCEPTION 'Không có quyền xem hồ sơ.' USING ERRCODE='42501';
 END IF;
 rooms:=csat_internal.study_rooms(p_student,p_class);
 RETURN jsonb_build_object('rooms',rooms,'links',(SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',s.session_id,'room',s.class_id,'date',s.date,'attended',true,
   'groups',csat_internal.oj_groups(s.session_id),'revision',m.revision
 ) ORDER BY s.date DESC,s.start_time DESC,s.session_id),'[]')
 FROM jsonb_array_elements(rooms#>'{0,lessons}') l
 JOIN public.sessions s ON s.session_id=(l->>'id')::uuid
 JOIN public.oj_session_contests m USING(session_id)
 WHERE l->>'present'='true' AND s.class_id=p_class));
END $$;
REVOKE ALL ON FUNCTION public.tutor_study(uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tutor_study(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.parent_study(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_study(uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261230_73');
NOTIFY pgrst,'reload schema';
COMMIT;
