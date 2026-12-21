BEGIN;
CREATE TABLE csat_internal.topic_modes(
 class_id uuid REFERENCES public.classes ON DELETE CASCADE, ref text, manual boolean NOT NULL,
 PRIMARY KEY(class_id,ref)
);
CREATE TABLE csat_internal.weekly_targets(
 class_id uuid REFERENCES public.classes ON DELETE CASCADE, week_end date, ref text, revision integer,
 old_target integer, new_target integer, ready boolean NOT NULL, reason text, achievements jsonb,
 PRIMARY KEY(class_id,week_end,ref)
);
ALTER TABLE csat_internal.topic_modes ENABLE ROW LEVEL SECURITY;
ALTER TABLE csat_internal.weekly_targets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.topic_modes,csat_internal.weekly_targets FROM PUBLIC,anon,authenticated,service_role;

ALTER FUNCTION public.tutor_publication(uuid,uuid,text,integer,jsonb) SET SCHEMA csat_internal;
REVOKE ALL ON FUNCTION csat_internal.tutor_publication(uuid,uuid,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.tutor_publication(p_class uuid,p_student uuid,p_action text,p_version integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE draft jsonb; result jsonb; item jsonb;
BEGIN
 IF p_student IS NULL AND p_action='publish' THEN
   draft:=csat_internal.tutor_publication(p_class,NULL,'read',0,NULL)->'changes';
 END IF;
 result:=csat_internal.tutor_publication(p_class,p_student,p_action,p_version,p_payload);
 IF draft IS NOT NULL THEN
  FOR item IN SELECT value FROM jsonb_array_elements(draft) LOOP
   INSERT INTO csat_internal.topic_modes VALUES(p_class,item->>'ref',coalesce(item->>'origin','manual')<>'auto')
   ON CONFLICT(class_id,ref) DO UPDATE SET manual=excluded.manual;
  END LOOP;
 END IF;
 IF p_student IS NULL AND p_action='read' THEN
   result:=result||jsonb_build_object(
    'manual',coalesce((SELECT jsonb_agg(ref ORDER BY ref) FROM csat_internal.topic_modes WHERE class_id=p_class AND manual),'[]'),
    'weekly',coalesce((SELECT jsonb_object_agg(ref,jsonb_build_object('date',week_end,'reason',reason,'raised',new_target>old_target))
     FROM (SELECT DISTINCT ON(ref) * FROM csat_internal.weekly_targets WHERE class_id=p_class ORDER BY ref,week_end DESC) w),'{}'));
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.tutor_publication(uuid,uuid,text,integer,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tutor_publication(uuid,uuid,text,integer,jsonb) TO authenticated;

-- Decorate only the matching published revision and the authorized child's achievement.
ALTER FUNCTION public.learning_progress_view(uuid,uuid) SET SCHEMA csat_internal;
REVOKE ALL ON FUNCTION csat_internal.learning_progress_view(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.learning_progress_view(p_student uuid,p_class uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE viewdata jsonb; items jsonb;
BEGIN
 viewdata:=csat_internal.learning_progress_view(p_student,p_class);
 SELECT coalesce(jsonb_agg(CASE WHEN w.ref IS NULL THEN e ELSE e||jsonb_build_object(
  'raised',jsonb_build_object('from',w.old_target,'date',w.week_end,'achievement',w.achievements->p_student::text)) END ORDER BY idx),'[]')
 INTO items FROM jsonb_array_elements(viewdata->'entries') WITH ORDINALITY a(e,idx)
 LEFT JOIN csat_internal.weekly_targets w ON e->>'kind'='topic' AND w.class_id=(e->>'class_id')::uuid
 AND w.ref=e->>'ref' AND w.revision=(e->>'revision')::int AND w.new_target>w.old_target;
 RETURN viewdata||jsonb_build_object('entries',items);
END $$;
REVOKE ALL ON FUNCTION public.learning_progress_view(uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.learning_progress_view(uuid,uuid) TO authenticated;

-- Service-only read and compare-and-commit. Recreate the assigned tutor's scope, never a global OJ roster.
CREATE FUNCTION public.oj_weekly_targets(p_class uuid,p_week date,p_run jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; claims text:=current_setting('request.jwt.claims',true); program text;
 ctx jsonb; ws jsonb; topic jsonb; decision jsonb; old integer; next_level integer; rev integer;
 ready boolean; reason text; refcode text; levels integer[]:=ARRAY[800,1000,1200,1500,1800,2000];
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' OR p_week IS NULL OR extract(dow FROM p_week)<>0
 OR p_week+time '23:59'>now() AT TIME ZONE 'Asia/Ho_Chi_Minh' THEN
   RAISE EXCEPTION 'Sai quyền hoặc chưa đến kỳ.' USING ERRCODE='42501';
 END IF;
 IF p_class IS NULL THEN
   RETURN (SELECT coalesce(jsonb_agg(c.class_id ORDER BY c.class_id),'[]') FROM public.classes c
    WHERE c.status='active' AND EXISTS(SELECT FROM csat_internal.learning_progress l WHERE l.class_id=c.class_id AND l.kind='topic')
    AND NOT EXISTS(SELECT FROM csat_internal.weekly_targets w WHERE w.class_id=c.class_id AND w.week_end=p_week));
 END IF;
 SELECT t.auth_uid,c.program_code INTO actor,program FROM public.classes c JOIN public.tutors t USING(tutor_id)
 JOIN auth.users u ON u.id=t.auth_uid WHERE c.class_id=p_class AND c.status='active' AND NOT t.is_deleted
 AND (u.banned_until IS NULL OR u.banned_until<now()) FOR UPDATE OF c;
 IF actor IS NULL THEN RAISE EXCEPTION 'Lớp không còn hoạt động.' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT FROM csat_internal.weekly_targets WHERE class_id=p_class AND week_end>=p_week) THEN RETURN NULL; END IF;
 PERFORM set_config('request.jwt.claims',(SELECT jsonb_build_object('role','authenticated','sub',u.id,'app_metadata',u.raw_app_meta_data)::text FROM auth.users u WHERE u.id=actor),true);
 ws:=public.tutor_publication(p_class,NULL,'read',0,NULL);
 ctx:=jsonb_build_object('actor',actor,'program',program,'links',public.oj_grants_workspace(p_class,''),
   'size',jsonb_array_length(ws->'roster'),'topics',ws->'entries','manual',ws->'manual','version',ws->'version',
   'drafts',coalesce((SELECT jsonb_agg(x->>'ref' ORDER BY x->>'ref') FROM csat_internal.tutor_publications d
     CROSS JOIN LATERAL jsonb_array_elements(d.changes) x WHERE d.class_id=p_class AND d.actor=auth.uid()
     AND x->>'kind' IN ('topic','assessment')),'[]'),
   'goals',coalesce((SELECT jsonb_object_agg(code,n) FROM (
    SELECT part->>'code' code,count(DISTINCT student_id) n FROM
    (SELECT DISTINCT ON(student_id,ref) * FROM csat_internal.learning_progress
     WHERE class_id=p_class AND kind='exam' ORDER BY student_id,ref,revision DESC) g
    CROSS JOIN LATERAL jsonb_array_elements(g.body->'parts') part
    WHERE g.published AND part->>'code' IS NOT NULL AND EXISTS(SELECT FROM public.class_students s
      WHERE s.class_id=p_class AND s.student_id=g.student_id AND s.status='active')
    GROUP BY 1 HAVING count(DISTINCT student_id)>=2) counts),'{}'));
 IF p_run IS NULL THEN PERFORM set_config('request.jwt.claims',claims,true);RETURN ctx;END IF;
 IF p_run->'context' IS DISTINCT FROM ctx THEN RAISE EXCEPTION 'Lớp vừa thay đổi.' USING ERRCODE='40001'; END IF;
 FOR topic IN SELECT value FROM jsonb_array_elements(ws->'entries') LOOP
  refcode:=topic->>'ref'; rev:=(topic->>'revision')::int;
  old:=(topic->'body'->>'target')::int; next_level:=old;
  decision:=p_run->'decisions'->refcode;
  ready:=coalesce(decision->>'status'='ready',false);
  reason:=coalesce(decision->>'reason','Chưa đủ dữ liệu mới.');
  IF topic->>'published'<>'true' OR topic->'body'->>'taught'<>'true' OR ctx->'manual'?refcode OR ctx->'drafts'?refcode THEN
   ready:=false;reason:='Giữ nguyên theo thiết lập của gia sư.';
  ELSIF ready AND old<2000 AND EXISTS(SELECT FROM csat_internal.weekly_targets w WHERE w.class_id=p_class
    AND w.week_end=p_week-7 AND w.ref=refcode AND w.ready AND w.revision=rev AND w.old_target=w.new_target) THEN
    next_level:=levels[array_position(levels,old)+1];
    rev:=public.record_learning_progress(p_class,NULL,'topic',refcode,rev,true,
     (topic->'body')||jsonb_build_object('target',next_level));
    reason:='Đã nâng một mức sau hai tuần đủ điều kiện. '||reason;
  END IF;
  INSERT INTO csat_internal.weekly_targets VALUES(p_class,p_week,refcode,rev,old,next_level,ready,left(reason,320),
   CASE WHEN next_level>old THEN decision->'achievements' ELSE NULL END);
 END LOOP;
 PERFORM set_config('request.jwt.claims',claims,true);
 RETURN jsonb_build_object('completed',true);
END $$;
REVOKE ALL ON FUNCTION public.oj_weekly_targets(uuid,date,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.oj_weekly_targets(uuid,date,jsonb) TO service_role;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261222_65');
NOTIFY pgrst,'reload schema';
COMMIT;
