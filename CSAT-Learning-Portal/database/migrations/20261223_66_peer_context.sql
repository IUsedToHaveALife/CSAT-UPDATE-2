BEGIN;
CREATE TABLE csat_internal.peer_profile (
 student_id uuid PRIMARY KEY REFERENCES public.students ON DELETE CASCADE,
 grade smallint CHECK(grade BETWEEN 1 AND 12), school_year integer,
 started date CHECK(extract(day FROM started)=1), revision integer NOT NULL,
 actor uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((grade IS NULL)=(started IS NULL))
);
CREATE TABLE csat_internal.peer_score (
 student_id uuid REFERENCES public.students ON DELETE CASCADE, week_end date CHECK(extract(dow FROM week_end)=0),
 instance_id uuid NOT NULL, profile_id bigint NOT NULL, grant_id bigint NOT NULL, grant_revision integer NOT NULL,
 mapping_revision integer NOT NULL, theta double precision NOT NULL CHECK(theta BETWEEN -50 AND 50),
 se double precision NOT NULL CHECK(se>0 AND se<=0.5), n integer NOT NULL CHECK(n>=8),
 PRIMARY KEY(student_id,week_end), UNIQUE(instance_id,profile_id,week_end)
);
CREATE INDEX peer_by_week ON csat_internal.peer_score(week_end,student_id);
ALTER TABLE csat_internal.peer_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE csat_internal.peer_score ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.peer_score,csat_internal.peer_profile FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION csat_internal.peer_year(d date) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT extract(year FROM d-interval '8 months')::int
$$;
CREATE FUNCTION csat_internal.peer_months(d date,started date) RETURNS int LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT (extract(year FROM d)-extract(year FROM started))::int*12+extract(month FROM d)::int-extract(month FROM started)::int
$$;
CREATE FUNCTION csat_internal.peer_band(months int) RETURNS int LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN months<6 THEN months/3*3 ELSE months/6*6 END
$$;
CREATE VIEW csat_internal.peer_active AS
 SELECT p.student_id,p.grade,p.started,p.school_year,p.revision AS profile_revision,
 m.instance_id,m.profile_id,m.grant_id,m.grant_revision,m.revision AS mapping_revision
 FROM csat_internal.peer_profile p JOIN public.students s USING(student_id)
 JOIN public.student_oj_accounts m USING(student_id)
 WHERE m.state='active' AND s.is_deleted IS NOT TRUE AND p.grade IS NOT NULL AND EXISTS(
 SELECT FROM public.class_students cs JOIN public.classes c USING(class_id)
 WHERE cs.student_id=p.student_id AND cs.status='active' AND c.status='active');
REVOKE ALL ON csat_internal.peer_active FROM PUBLIC,anon,authenticated,service_role;

-- Only the job may obtain account handles and submit validated v2 snapshots.
CREATE FUNCTION public.oj_peer_batch(p_week date,p_instance uuid,p_measure jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date; rec record;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' OR p_week IS NULL OR extract(dow FROM p_week)<>0
 OR p_week+time '23:59'>now() AT TIME ZONE 'Asia/Ho_Chi_Minh' OR p_week<today-7 THEN
   RAISE EXCEPTION 'Sai quyền hoặc sai kỳ.' USING ERRCODE='42501';
 END IF;
 IF p_measure IS NULL THEN
   RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('student',a.student_id,'profile',a.profile_id,
    'grant',a.grant_id,'revision',a.grant_revision,'mapping',a.mapping_revision,'version',a.profile_revision)
    ORDER BY a.student_id),'[]') FROM csat_internal.peer_active a
    WHERE a.instance_id=p_instance AND a.started<=p_week AND a.school_year=csat_internal.peer_year(p_week)
    AND NOT EXISTS(SELECT FROM csat_internal.peer_score v WHERE v.student_id=a.student_id AND v.week_end=p_week
      AND (v.instance_id,v.profile_id,v.grant_id,v.grant_revision,v.mapping_revision)=(a.instance_id,a.profile_id,a.grant_id,a.grant_revision,a.mapping_revision)));
 END IF;
 SELECT * INTO rec FROM csat_internal.peer_active a WHERE a.student_id=(p_measure->>'student')::uuid
   AND a.instance_id=p_instance AND a.profile_id=(p_measure->>'profile')::bigint AND a.grant_id=(p_measure->>'grant')::bigint
   AND a.grant_revision=(p_measure->>'revision')::int AND a.mapping_revision=(p_measure->>'mapping')::int
   AND a.profile_revision=(p_measure->>'version')::int AND a.started<=p_week AND a.school_year=csat_internal.peer_year(p_week);
 IF NOT FOUND THEN RAISE EXCEPTION 'Liên kết đã thay đổi.' USING ERRCODE='40001';END IF;
 INSERT INTO csat_internal.peer_score AS v VALUES(rec.student_id,p_week,p_instance,rec.profile_id,rec.grant_id,
  rec.grant_revision,rec.mapping_revision,(p_measure->>'theta')::float8,(p_measure->>'se')::float8,(p_measure->>'n')::int)
 ON CONFLICT(student_id,week_end) DO UPDATE SET instance_id=excluded.instance_id,profile_id=excluded.profile_id,
  grant_id=excluded.grant_id,grant_revision=excluded.grant_revision,mapping_revision=excluded.mapping_revision,
  theta=excluded.theta,se=excluded.se,n=excluded.n
 WHERE (v.instance_id,v.profile_id,v.grant_id,v.grant_revision,v.mapping_revision)
 IS DISTINCT FROM (excluded.instance_id,excluded.profile_id,excluded.grant_id,excluded.grant_revision,excluded.mapping_revision);
 DELETE FROM csat_internal.peer_score WHERE week_end<today-70;
 RETURN 'true';
END $$;
REVOKE ALL ON FUNCTION public.oj_peer_batch(date,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.oj_peer_batch(date,uuid,jsonb) TO service_role;

-- A confirmed school grade expires in September. Never infer grade or programming start from birthdays or enrollment.
CREATE FUNCTION public.peer_profile(p_student uuid,p_class uuid,p_change jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
 yr int:=csat_internal.peer_year(today); g int; d date; rowdata csat_internal.peer_profile;
BEGIN
 IF auth.uid() IS NULL OR p_class IS NULL OR public.is_current_class_tutor(p_class) IS NOT TRUE THEN
   RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501'; END IF;
 PERFORM public.learning_progress_view(p_student,p_class);
 IF p_change IS NOT NULL THEN
   PERFORM 1 FROM public.students WHERE student_id=p_student FOR UPDATE;
   IF (p_change->>'version')::int IS DISTINCT FROM coalesce((SELECT revision FROM csat_internal.peer_profile WHERE student_id=p_student),0)
     THEN RAISE EXCEPTION 'Thông tin vừa thay đổi. Vui lòng tải lại.' USING ERRCODE='40001'; END IF;
   IF p_change->>'action'='save' AND p_change->>'grade' ~ '^([1-9]|1[0-2])$'
    AND p_change->>'started' ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    g:=(p_change->>'grade')::int; d:=(p_change->>'started'||'-01')::date;
    IF d>today OR d<date '2000-01-01' THEN RAISE EXCEPTION 'Tháng bắt đầu không hợp lệ.' USING ERRCODE='22023';END IF;
   ELSIF (p_change->>'action') IS DISTINCT FROM 'clear' THEN
    RAISE EXCEPTION 'Kiểm tra khối lớp và tháng bắt đầu.' USING ERRCODE='22023';
   END IF;
   INSERT INTO csat_internal.peer_profile AS p VALUES(p_student,g,yr,d,1,auth.uid(),now())
    ON CONFLICT(student_id) DO UPDATE SET grade=g,school_year=yr,started=d,revision=p.revision+1,actor=auth.uid(),updated_at=now();
   IF g IS NULL THEN DELETE FROM csat_internal.peer_score WHERE student_id=p_student;END IF;
 END IF;
 SELECT * INTO rowdata FROM csat_internal.peer_profile WHERE student_id=p_student;
 RETURN jsonb_build_object('grade',CASE WHEN rowdata.school_year=yr THEN rowdata.grade END,
  'started',to_char(rowdata.started,'YYYY-MM'),'year',yr,'version',coalesce(rowdata.revision,0),'month',to_char(today,'YYYY-MM'));
END $$;
REVOKE ALL ON FUNCTION public.peer_profile(uuid,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.peer_profile(uuid,uuid,jsonb) TO authenticated;

-- Only a label and the child's own context cross the authenticated boundary.
CREATE FUNCTION public.peer_report(p_student uuid,p_class uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
 w date:=today-extract(dow FROM today)::int; me record; stats record; label text; months int;
BEGIN
 PERFORM public.learning_progress_view(p_student,p_class);
 IF w+time '23:59'>now() AT TIME ZONE 'Asia/Ho_Chi_Minh' THEN w:=w-7;END IF;
 SELECT a.*,n.theta,n.se,o.theta AS old,o.se AS old_se INTO me FROM csat_internal.peer_active a
 JOIN csat_internal.peer_score n USING(student_id,instance_id,profile_id,grant_id,grant_revision,mapping_revision)
 LEFT JOIN csat_internal.peer_score o ON o.student_id=a.student_id AND o.week_end=w-28 AND o.instance_id=a.instance_id
   AND o.profile_id=a.profile_id AND o.grant_id=a.grant_id AND o.grant_revision=a.grant_revision AND o.mapping_revision=a.mapping_revision
   AND a.started<=w-28
 WHERE a.student_id=p_student AND n.week_end=w AND a.school_year=csat_internal.peer_year(today)
 AND a.school_year=csat_internal.peer_year(w) AND a.started<=w;
 IF NOT FOUND THEN RETURN NULL; END IF;
 months:=csat_internal.peer_months(w,me.started);
 WITH peers AS (
  SELECT n.theta,n.theta-o.theta AS delta FROM csat_internal.peer_active a
  JOIN csat_internal.peer_score n USING(student_id,instance_id,profile_id,grant_id,grant_revision,mapping_revision)
  LEFT JOIN csat_internal.peer_score o ON o.student_id=a.student_id AND o.week_end=w-28 AND o.instance_id=a.instance_id
    AND o.profile_id=a.profile_id AND o.grant_id=a.grant_id AND o.grant_revision=a.grant_revision AND o.mapping_revision=a.mapping_revision
    AND a.started<=w-28
  WHERE a.student_id<>p_student AND n.week_end=w AND a.instance_id=me.instance_id
   AND a.grade=me.grade AND a.school_year=me.school_year AND a.started<=w
   AND csat_internal.peer_band(csat_internal.peer_months(w,a.started))=csat_internal.peer_band(months)
 )
 SELECT count(*) AS total,percentile_cont(0.5) WITHIN GROUP(ORDER BY theta) AS med,
   avg(CASE WHEN theta<me.theta THEN 1 WHEN theta=me.theta THEN 0.5 ELSE 0 END) AS pct,
   count(delta) AS paired,percentile_cont(0.8) WITHIN GROUP(ORDER BY delta) AS gain
 INTO stats FROM peers;
 IF stats.total<10 THEN RETURN NULL; END IF;
 label:=CASE
  WHEN stats.paired>=10 AND me.theta-me.old>greatest(stats.gain,1.96*sqrt(me.se^2+me.old_se^2)) THEN 'progress'
  WHEN stats.pct>=0.85 AND me.theta-stats.med>=1.96*me.se THEN 'outstanding'
  WHEN stats.pct>=0.65 AND me.theta-stats.med>=me.se THEN 'strong'
  WHEN stats.pct<=0.15 AND stats.med-me.theta>=1.96*me.se THEN 'support'
  ELSE 'similar' END;
 RETURN jsonb_build_object('grade',me.grade,'months',months,'week',w,'label',label);
END $$;
REVOKE ALL ON FUNCTION public.peer_report(uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.peer_report(uuid,uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261223_66');
NOTIFY pgrst,'reload schema';
COMMIT;
