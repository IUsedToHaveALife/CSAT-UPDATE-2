BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE csat_internal.lesson_goals(
 code text PRIMARY KEY REFERENCES csat_internal.lesson_names, topics text[] NOT NULL,
 actor uuid NOT NULL, stamp timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE csat_internal.lesson_records(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sid uuid NOT NULL REFERENCES public.sessions ON DELETE CASCADE,
 course uuid REFERENCES csat_internal.class_courses ON DELETE CASCADE,
 mode text NOT NULL, items jsonb NOT NULL, topics text[] NOT NULL, reason text NOT NULL,
 actor uuid NOT NULL, stamp timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lesson_latest ON csat_internal.lesson_records(sid,seq DESC);
ALTER TABLE csat_internal.learning_progress ADD COLUMN via_attendance boolean NOT NULL DEFAULT false;
REVOKE ALL ON csat_internal.lesson_records,csat_internal.lesson_goals FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION csat_internal.is_cover(s public.sessions) RETURNS boolean LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE ok boolean;
BEGIN
 IF to_regclass('csat_internal.cover') IS NULL OR s.date<>(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date THEN RETURN false; END IF;
 EXECUTE 'SELECT EXISTS(SELECT FROM csat_internal.cover WHERE sid=$1 AND tutor=$2 AND tutor=$3)'
 INTO ok USING s.session_id,s.tutor_id_snapshot,public.current_tutor_id();
 RETURN ok;
END $$;
REVOKE ALL ON FUNCTION csat_internal.is_cover(public.sessions) FROM PUBLIC;

CREATE FUNCTION csat_internal.topic_list(data jsonb) RETURNS text[] LANGUAGE plpgsql SET search_path='' AS $$
DECLARE codes text[];
BEGIN
 IF jsonb_typeof(data) IS DISTINCT FROM 'array' OR jsonb_array_length(data)>44 THEN
  RAISE EXCEPTION 'Danh sách kiến thức không hợp lệ.' USING ERRCODE='22023';
 END IF;
 codes:=ARRAY(SELECT DISTINCT x FROM jsonb_array_elements_text(data) x ORDER BY x);
 IF EXISTS(SELECT FROM unnest(codes) x WHERE NOT EXISTS(SELECT FROM csat_internal.course_modules m WHERE x=ANY(m.topics))) THEN
  RAISE EXCEPTION 'Mã kiến thức không hợp lệ.' USING ERRCODE='22023';
 END IF;
 RETURN codes;
END $$;
REVOKE ALL ON FUNCTION csat_internal.topic_list(jsonb) FROM PUBLIC;

-- Keep the goals separate from OJ tags. Only explicit admin selections can prefill a tutor form.
DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('csat_internal.course_state(csat_internal.class_courses)'::regprocedure);
 IF strpos(d,'SELECT k.*,w.payload')=0 THEN RAISE EXCEPTION 'Missing course catalog'; END IF;
 d:=replace(d,'''mark'',a.mark','''integrated'',EXISTS(SELECT FROM csat_internal.lesson_records WHERE sid=a.sid),''mark'',a.mark');
 EXECUTE replace(d,'SELECT k.*,w.payload','SELECT k.*,coalesce((SELECT topics FROM csat_internal.lesson_goals WHERE code=k.key),''{}'') goals,w.payload');
END $$;

CREATE FUNCTION public.lesson_content(p_class uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.sessions; h csat_internal.class_courses; doc jsonb; slot jsonb; last_row csat_internal.lesson_records;
 code_key text:=p_input->>'key'; codes text[]; admin boolean:=public.is_admin() IS TRUE;
BEGIN
 IF p_input->>'action'='goals' THEN
  IF NOT admin THEN RAISE EXCEPTION 'Chỉ admin được duyệt kiến thức mẫu.' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM public.classes WHERE class_id=p_class FOR UPDATE;
  IF NOT EXISTS(SELECT FROM csat_internal.class_courses c,jsonb_array_elements(c.catalog->'lessons') l
    WHERE c.class_id=p_class AND c.closed IS NULL AND l->>'classwork'=code_key) THEN
   RAISE EXCEPTION 'Buổi mẫu không thuộc khóa hiện tại.' USING ERRCODE='22023';
  END IF;
  codes:=csat_internal.topic_list(p_input->'topics');
  INSERT INTO csat_internal.lesson_goals AS g(code,topics,actor) VALUES(code_key,codes,auth.uid())
   ON CONFLICT(code) DO UPDATE SET topics=excluded.topics,actor=excluded.actor,stamp=now()
   WHERE g.topics=csat_internal.topic_list(p_input->'previous');
  IF NOT FOUND THEN RAISE EXCEPTION 'Mục tiêu vừa thay đổi. Hãy tải lại.' USING ERRCODE='40001'; END IF;
  RETURN to_jsonb(codes);
 END IF;
 SELECT * INTO s FROM public.sessions WHERE session_id=(p_input->>'sid')::uuid AND class_id=p_class;
 IF NOT FOUND OR auth.uid() IS NULL OR (admin OR (public.is_current_class_tutor(p_class) IS TRUE AND
    coalesce(s.tutor_id_snapshot,CASE WHEN s.status='scheduled' THEN csat_internal.tutor_on(s.class_id,s.date) END)=public.current_tutor_id()) OR csat_internal.is_cover(s)) IS NOT TRUE THEN
   RAISE EXCEPTION 'Bạn không phụ trách buổi học này.' USING ERRCODE='42501';
 END IF;
 SELECT * INTO h FROM csat_internal.class_courses WHERE class_id=p_class AND closed IS NULL;
 IF h.id IS NOT NULL THEN
  doc:=csat_internal.course_state(h);
  SELECT x INTO slot FROM jsonb_array_elements(doc->'sessions') x WHERE x->>'id'=s.session_id::text;
 END IF;
 SELECT * INTO last_row FROM csat_internal.lesson_records WHERE sid=s.session_id ORDER BY seq DESC LIMIT 1;
 RETURN jsonb_build_object('course',h.id,'revision',doc->'revision','seq',coalesce(last_row.seq,0),
  'archived', (h.id IS NOT NULL AND slot IS NULL) OR EXISTS(SELECT FROM csat_internal.class_courses old
    WHERE old.class_id=p_class AND old.closed IS NOT NULL AND old.snapshot->'sessions' ? s.session_id::text),
  'scope',coalesce(h.topics,'{}'),'review',coalesce(doc->'stats'->>'phase'='review',false),
  'items',coalesce((SELECT jsonb_agg(jsonb_build_object('key',i->'key','title',i->'title','module',i->'module',
    'num',i->'num','state',i->'state','goals',i->'goals','linked',EXISTS(SELECT FROM jsonb_array_elements(slot->'links') l
      WHERE l->>'key'=i->>'key' AND l->>'category'='classwork')) ORDER BY n)
     FROM jsonb_array_elements(doc->'items') WITH ORDINALITY t(i,n)),'[]'),
  'mark',slot->'mark','topics',coalesce(last_row.topics,'{}'),'mode',last_row.mode,
  'recent',ARRAY(SELECT ref FROM csat_internal.learning_progress WHERE class_id=p_class AND kind='topic'
    AND published AND body->>'taught'='true' GROUP BY ref ORDER BY max(recorded_at) DESC LIMIT 5));
END $$;
REVOKE ALL ON FUNCTION public.lesson_content(uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.lesson_content(uuid,jsonb) TO authenticated;

-- Only reverse revisions owned by attendance, never a manual entry or an existing assessment.
CREATE FUNCTION csat_internal.sync_lesson_topics(room uuid,course_id uuid,before_codes text[],codes text[]) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE k text; prev csat_internal.learning_progress; taught boolean; target int; program text;
BEGIN
 SELECT program_code INTO program FROM public.classes WHERE class_id=room;
 FOR k IN SELECT DISTINCT unnest(before_codes||codes) LOOP
  SELECT * INTO prev FROM csat_internal.learning_progress WHERE class_id=room AND kind='topic' AND ref=k ORDER BY revision DESC LIMIT 1;
  taught:=k=ANY(codes);
  IF taught THEN
   IF prev.published AND prev.body->>'taught'='true' THEN CONTINUE; END IF;
  ELSE
   IF prev.via_attendance IS NOT TRUE OR prev.published IS NOT TRUE OR EXISTS(
    SELECT FROM public.sessions s JOIN LATERAL (SELECT r.topics,r.course FROM csat_internal.lesson_records r
     WHERE r.sid=s.session_id ORDER BY seq DESC LIMIT 1) l ON true
    WHERE s.class_id=room AND s.status='completed' AND l.course IS NOT DISTINCT FROM course_id AND k=ANY(l.topics))
    OR EXISTS(SELECT FROM csat_internal.learning_progress WHERE class_id=room AND kind='assessment' AND ref=k
      AND body->>'topic_revision'=prev.revision::text AND published)
   THEN CONTINUE; END IF;
  END IF;
  target:=coalesce((prev.body->>'target')::int,CASE
    WHEN left(k,1)='A' AND program IN ('BC','C') THEN 1500
    WHEN left(k,1)='A' AND program='B' OR left(k,1)='B' AND program IN ('BC','C') THEN 1200
    WHEN left(k,1)='A' AND program IN ('AB','A1B','A2B') OR left(k,1)='B' AND program='B'
      OR left(k,1)='C' AND program IN ('BC','C') THEN 1000 ELSE 800 END);
  INSERT INTO csat_internal.learning_progress(class_id,kind,ref,revision,published,body,actor,via_attendance)
    VALUES(room,'topic',k,coalesce(prev.revision,0)+1,taught,jsonb_build_object('taught',taught,'target',target),auth.uid(),true);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION csat_internal.sync_lesson_topics(uuid,uuid,text[],text[]) FROM PUBLIC;
CREATE FUNCTION csat_internal.save_lesson(s public.sessions,data jsonb) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE ctx jsonb; old csat_internal.lesson_records; codes text[]; work jsonb:=data->'items';
 mode text:=data->>'mode'; why text:=btrim(coalesce(data->>'reason','')); cid uuid;
BEGIN
 IF jsonb_typeof(data) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Cần xác nhận nội dung buổi học khi điểm danh.' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.classes WHERE class_id=s.class_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lớp đã ngừng hoạt động.' USING ERRCODE='22023'; END IF;
 ctx:=public.lesson_content(s.class_id,jsonb_build_object('sid',s.session_id));
 cid:=(ctx->>'course')::uuid;
 IF ctx->>'archived'='true' THEN RAISE EXCEPTION 'Buổi thuộc khóa cũ. Liên hệ quản trị để sửa điểm danh.' USING ERRCODE='22023'; END IF;
 IF data->>'seq' IS DISTINCT FROM ctx->>'seq' OR data->>'revision' IS DISTINCT FROM ctx->>'revision'
    OR data->>'course' IS DISTINCT FROM ctx->>'course' THEN
  RAISE EXCEPTION 'Nội dung đã thay đổi, hãy tải lại buổi học.' USING ERRCODE='40001';
 END IF;
 codes:=csat_internal.topic_list(data->'topics');
 IF coalesce(mode,'') NOT IN ('teach','review','outside') OR jsonb_typeof(work) IS DISTINCT FROM 'object'
  OR (mode='teach')<>(cardinality(codes)>0) OR ((mode<>'teach' OR cid IS NULL) AND work<>'{}')
  OR length(why)>500 THEN
   RAISE EXCEPTION 'Chọn kiến thức đã học hoặc xác nhận ôn tập, kiểm tra hay hoạt động khác.' USING ERRCODE='22023';
 END IF;
 IF mode<>'outside' AND NOT EXISTS(SELECT FROM public.session_attendance WHERE session_id=s.session_id AND status='attended') THEN
  RAISE EXCEPTION 'Không có học sinh có mặt. Hãy kiểm tra điểm danh hoặc chọn hoạt động khác.' USING ERRCODE='22023';
 END IF;
 SELECT * INTO old FROM csat_internal.lesson_records WHERE sid=s.session_id ORDER BY seq DESC LIMIT 1;
 IF old.topics=codes AND old.mode=mode AND old.items=work THEN RETURN; END IF;
 IF (old.seq IS NOT NULL OR mode='outside') AND why='' THEN RAISE EXCEPTION 'Cần ghi lý do.' USING ERRCODE='22023'; END IF;
 INSERT INTO csat_internal.lesson_records(sid,course,mode,items,topics,reason,actor)
 VALUES(s.session_id,cid,mode,work,codes,why,auth.uid());
 IF cid IS NOT NULL AND (ctx->'mark'->'items' IS DISTINCT FROM work OR ctx->'mark'->>'mode' IS DISTINCT FROM mode) THEN
  PERFORM public.course_progress(s.class_id,jsonb_build_object('action','record','sid',s.session_id,'course',cid,
    'revision',ctx->'revision','items',work,'mode',mode,'reason',why));
 END IF;
 PERFORM csat_internal.sync_lesson_topics(s.class_id,cid,coalesce(old.topics,'{}'),codes);
END $$;
REVOKE ALL ON FUNCTION csat_internal.save_lesson(public.sessions,jsonb) FROM PUBLIC;

-- Keep the existing roster, fee, billing lock and correction checks in the same transaction.
DO $$
DECLARE d text; guard text;
BEGIN
 d:=pg_get_functiondef('public.take_attendance_safe(uuid,jsonb)'::regprocedure);
 guard:='IF public.is_admin() IS NOT TRUE AND (NOT public.is_current_class_tutor(s.class_id)';
 IF strpos(d,guard)=0 OR strpos(d,'IF jsonb_typeof(p_attendance_data)')=0 OR strpos(d,'RETURN jsonb_build_object(''message''')=0
 THEN RAISE EXCEPTION 'Unexpected attendance definition'; END IF;
 d:=replace(d,'DECLARE s public.sessions','DECLARE content jsonb; s public.sessions');
 d:=replace(d,guard,$patch$
 IF s.status='scheduled' AND (s.tutor_id_snapshot IS NULL OR s.csat_fee_snapshot IS NULL) THEN
  UPDATE public.sessions SET tutor_id_snapshot=coalesce(tutor_id_snapshot,csat_internal.tutor_on(s.class_id,s.date)),
   csat_fee_snapshot=coalesce(csat_fee_snapshot,csat_internal.csat_on(s.class_id,s.date))
  WHERE session_id=p_session_id RETURNING * INTO s;
 END IF;
 IF public.is_admin() IS NOT TRUE AND NOT csat_internal.is_cover(s) AND (NOT public.is_current_class_tutor(s.class_id)$patch$);
 d:=replace(d,'IF jsonb_typeof(p_attendance_data)', $patch$
 IF jsonb_typeof(p_attendance_data)='object' THEN
  content:=p_attendance_data->'content';
  p_attendance_data:=p_attendance_data->'marks';
 END IF;
 IF jsonb_typeof(p_attendance_data)$patch$);
 EXECUTE replace(d,'RETURN jsonb_build_object(''message''',$patch$
 IF public.is_admin() IS NOT TRUE OR content IS NOT NULL THEN PERFORM csat_internal.save_lesson(s,content); END IF;
 RETURN jsonb_build_object('message'$patch$);

 d:=pg_get_functiondef('public.course_progress(uuid,jsonb)'::regprocedure);
 guard:='(mode=''teach'')<>(work<>''{}''::jsonb)';
 IF strpos(d,guard)=0 THEN RAISE EXCEPTION 'Unexpected course definition'; END IF;
 -- A class may learn new material without completing a standard lesson.
 d:=replace(d,guard,$patch$((mode='teach')<>(work<>'{}'::jsonb) AND NOT (mode='teach' AND EXISTS(
   SELECT FROM csat_internal.lesson_records WHERE lesson_records.sid=(slot->>'id')::uuid AND course=h.id)))$patch$);
 EXECUTE replace(d,'WHEN op=''record'' THEN',$patch$WHEN op='record' THEN
  IF EXISTS(SELECT FROM (SELECT * FROM csat_internal.lesson_records r WHERE r.sid=(slot->>'id')::uuid ORDER BY seq DESC LIMIT 1) latest
   WHERE latest.items IS DISTINCT FROM work OR latest.mode IS DISTINCT FROM p_input->>'mode') THEN
   RAISE EXCEPTION 'Sửa nội dung trong phần điểm danh của buổi học.' USING ERRCODE='22023';
  END IF;$patch$);
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261228_71');
NOTIFY pgrst,'reload schema';
COMMIT;
