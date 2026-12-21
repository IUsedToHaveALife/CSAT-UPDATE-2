BEGIN;
-- Rows are completed-month bands. Columns: grades 1–3, 4–5, 6–7, 8–9, 10–12.
CREATE TABLE csat_internal.path_benchmarks(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 revision integer NOT NULL DEFAULT 1, levels jsonb NOT NULL,
 actor uuid, updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO csat_internal.path_benchmarks(levels) VALUES(
 '[[null,800,800,800,800],[null,800,800,1000,1000],[null,800,1000,1200,1200],
   [null,1000,1200,1200,1500],[null,1200,1200,1500,1800],[null,1200,1500,1800,2000]]');
ALTER TABLE csat_internal.path_benchmarks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.path_benchmarks FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.path_benchmarks(p_version integer DEFAULT NULL,p_levels jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i integer; j integer; prev integer; v jsonb; m csat_internal.path_benchmarks;
BEGIN
 IF auth.uid() IS NULL OR public.is_admin() IS NOT TRUE THEN
   RAISE EXCEPTION 'Chỉ quản trị viên được chỉnh lộ trình.' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM csat_internal.path_benchmarks WHERE singleton FOR UPDATE;
 IF p_levels IS NOT NULL THEN
  IF p_version IS DISTINCT FROM m.revision THEN RAISE EXCEPTION 'Bảng vừa thay đổi. Hãy tải lại.' USING ERRCODE='40001'; END IF;
  IF jsonb_typeof(p_levels)<>'array' OR jsonb_array_length(p_levels)<>6 THEN RAISE EXCEPTION 'Cần 6 giai đoạn.' USING ERRCODE='22023';END IF;
  FOR j IN 0..4 LOOP
   prev:=0;
   FOR i IN 0..5 LOOP
    IF jsonb_typeof(p_levels->i)<>'array' OR jsonb_array_length(p_levels->i)<>5 THEN
     RAISE EXCEPTION 'Cần 5 nhóm khối lớp.' USING ERRCODE='22023';END IF;
    v:=p_levels->i->j;
    IF v='null'::jsonb THEN CONTINUE; END IF;
    IF v::text NOT IN ('800','1000','1200','1500','1800','2000') THEN
     RAISE EXCEPTION 'Mức độ khó không hợp lệ.' USING ERRCODE='22023'; END IF;
    IF v::int<prev THEN RAISE EXCEPTION 'Mức sau phải bằng hoặc cao hơn mức trước trong cùng nhóm lớp.' USING ERRCODE='22023'; END IF;
    prev:=v::int;
   END LOOP;
  END LOOP;
  UPDATE csat_internal.path_benchmarks SET levels=p_levels,revision=revision+1,updated_at=now(),actor=auth.uid()
   WHERE singleton RETURNING * INTO m;
 END IF;
 RETURN jsonb_build_object('revision',m.revision,'levels',m.levels);
END $$;
REVOKE ALL ON FUNCTION public.path_benchmarks(integer,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.path_benchmarks(integer,jsonb) TO authenticated;

-- For 5+ comparable peers use a weighted median, resistant to atypical results.
CREATE FUNCTION csat_internal.peer_weight(gap int,months int) RETURNS numeric
 LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $$
 SELECT CASE WHEN gap BETWEEN 0 AND 1 AND months BETWEEN 0 AND 4
 THEN 1.0-0.2*gap-0.05*months-0.05*greatest(0,months-2) ELSE 0 END
$$;
CREATE FUNCTION public.learning_context(p_student uuid,p_class uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
 w date:=today-extract(dow FROM today)::int; me record; duration integer; band int; col int; standard integer;
 peer jsonb; point record; med float8; label text;
BEGIN
 -- peer_report enforces the family or tutor scope before any profile lookup.
 peer:=public.peer_report(p_student,p_class);
 IF w+time '23:59'>now() AT TIME ZONE 'Asia/Ho_Chi_Minh' THEN w:=w-7;END IF;
 SELECT * INTO me FROM csat_internal.peer_active WHERE student_id=p_student
 AND school_year=csat_internal.peer_year(today) AND started<=today;
 IF NOT FOUND THEN RETURN NULL;END IF;
 duration:=csat_internal.peer_months(today,me.started);
 band:=CASE WHEN duration<3 THEN 0 WHEN duration<6 THEN 1 WHEN duration<12 THEN 2
   WHEN duration<18 THEN 3 WHEN duration<24 THEN 4 ELSE 5 END;
 col:=CASE WHEN me.grade<=3 THEN 0 WHEN me.grade<=5 THEN 1 WHEN me.grade<=7 THEN 2 WHEN me.grade<=9 THEN 3 ELSE 4 END;
 SELECT (levels->band->>col)::int INTO standard FROM csat_internal.path_benchmarks WHERE singleton;
 IF peer IS NOT NULL THEN peer:=peer||jsonb_build_object('tier',1);
 ELSIF me.started<=w AND me.school_year=csat_internal.peer_year(w) THEN
  SELECT theta,se INTO point FROM csat_internal.peer_score s WHERE s.student_id=p_student AND s.week_end=w
   AND (s.instance_id,s.profile_id,s.grant_id,s.grant_revision,s.mapping_revision)=
       (me.instance_id,me.profile_id,me.grant_id,me.grant_revision,me.mapping_revision);
  IF FOUND THEN
   WITH candidates AS (
    SELECT s.theta,csat_internal.peer_weight(abs(a.grade-me.grade),
      abs(csat_internal.peer_months(w,a.started)-csat_internal.peer_months(w,me.started))) AS weight
    FROM csat_internal.peer_active a JOIN csat_internal.peer_score s
      USING(student_id,instance_id,profile_id,grant_id,grant_revision,mapping_revision)
    WHERE a.student_id<>p_student AND s.week_end=w AND a.instance_id=me.instance_id
      AND a.school_year=me.school_year AND a.started<=w
   ), ranked AS (
    SELECT theta,sum(weight) OVER (ORDER BY theta) AS cumulative,sum(weight) OVER () AS total,
     count(*) OVER () AS n FROM candidates WHERE weight>0
   ) SELECT min(theta) INTO med FROM ranked WHERE n>=5 AND cumulative*2>=total;
   IF med IS NOT NULL THEN
    label:=CASE WHEN point.theta-med>=1.96*point.se THEN 'above'
      WHEN med-point.theta>=1.96*point.se THEN 'practice' ELSE 'near' END;
    peer:=jsonb_build_object('tier',2,'week',w,'label',label);
   END IF;
  END IF;
 END IF;
 RETURN jsonb_build_object('grade',me.grade,'months',duration,'standard',standard,'peer',peer);
END $$;
REVOKE ALL ON FUNCTION public.learning_context(uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.learning_context(uuid,uuid) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261224_67');
NOTIFY pgrst,'reload schema';
COMMIT;
