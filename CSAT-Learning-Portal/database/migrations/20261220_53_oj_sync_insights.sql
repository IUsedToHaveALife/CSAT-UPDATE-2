BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF (SELECT max(version) FROM csat_internal.schema_migrations) IS DISTINCT FROM '20261220_52' THEN
  RAISE EXCEPTION 'Migration 53 requires migration 52';
 END IF;
END $$;

-- Only the digest of approved, de-identified choices and the selected codes survive a restart.
CREATE TABLE csat_internal.insight_selections(
 fingerprint text PRIMARY KEY CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 codes text[] NOT NULL CHECK(cardinality(codes)=3), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION public.oj_insight_selection(p_fingerprint text,p_codes text[] DEFAULT NULL)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE insufficient_privilege; END IF;
 IF p_codes IS NOT NULL THEN
   IF (SELECT count(DISTINCT x) FROM unnest(p_codes) x WHERE x ~ '^[a-zA-Z0-9_-]{1,48}$')<>3 THEN
     RAISE invalid_parameter_value;
   END IF;
   INSERT INTO csat_internal.insight_selections VALUES(p_fingerprint,p_codes,now()) ON CONFLICT DO NOTHING;
 END IF;
 RETURN (SELECT codes FROM csat_internal.insight_selections WHERE fingerprint=p_fingerprint);
END $$;

-- Each lease identifies one learner in one session. A late reply cannot overwrite a newer lease.
CREATE TABLE csat_internal.oj_sync(
 session_id uuid REFERENCES public.oj_session_contests ON DELETE CASCADE,
 student_id uuid REFERENCES public.student_oj_accounts ON DELETE CASCADE,
 lease uuid NOT NULL, checked_at timestamptz NOT NULL, binding jsonb NOT NULL,
 as_of timestamptz, result jsonb, PRIMARY KEY(session_id,student_id)
);
REVOKE ALL ON csat_internal.oj_sync,csat_internal.insight_selections FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION csat_internal.sync_context(sid uuid,student uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('instance',m.instance_id,'profile',m.profile_id,'revision',m.grant_revision,
   'mapping_revision',m.revision,'version',c.revision,'ids',c.contest_ids,'roster',r.members,
   'complete',r.actual=r.total AND NOT EXISTS(
     SELECT 1 FROM public.class_fee_history h WHERE h.class_id=s.class_id AND h.source='baseline'
      AND s.date<h.effective_from AND NOT EXISTS(SELECT 1 FROM public.session_roster_verifications v WHERE v.session_id=sid)))
 FROM public.oj_session_contests c JOIN public.sessions s USING(session_id)
 JOIN public.student_oj_accounts m ON m.student_id=student
 CROSS JOIN LATERAL (
   SELECT count(*) total,count(a.profile_id) FILTER(WHERE st.is_deleted IS NOT TRUE) actual,
    jsonb_agg(jsonb_build_object('profile_id',a.profile_id,'revision',a.grant_revision,'mapping',a.revision)
     ORDER BY a.profile_id) FILTER(WHERE a.profile_id IS NOT NULL AND st.is_deleted IS NOT TRUE) members,
    bool_or(x.student_id=student AND st.is_deleted IS NOT TRUE) included
   FROM csat_internal.session_roster(c.session_id) x JOIN public.students st USING(student_id)
   LEFT JOIN public.student_oj_accounts a ON a.student_id=x.student_id AND a.instance_id=m.instance_id AND a.state='active'
 ) r
 WHERE c.session_id=sid AND cardinality(c.contest_ids)>0 AND m.state='active' AND s.status<>'cancelled' AND r.included
$$;
REVOKE ALL ON FUNCTION csat_internal.sync_context(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.oj_sync_claim(p_instance uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE job record; ctx jsonb; jobs jsonb:='[]'; token uuid;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE insufficient_privilege; END IF;
 IF NOT pg_try_advisory_xact_lock(5320261220) THEN RETURN jobs; END IF;
 DELETE FROM csat_internal.oj_sync d WHERE d.binding IS DISTINCT FROM csat_internal.sync_context(d.session_id,d.student_id);
 FOR job IN
  SELECT c.session_id,m.student_id FROM public.oj_session_contests c JOIN public.sessions s USING(session_id)
  CROSS JOIN LATERAL csat_internal.session_roster(c.session_id) x
  JOIN public.student_oj_accounts m ON x.student_id=m.student_id
  JOIN public.students st ON st.student_id=m.student_id
  LEFT JOIN csat_internal.oj_sync d ON d.session_id=c.session_id AND d.student_id=m.student_id
  WHERE m.instance_id=p_instance AND m.state='active' AND st.is_deleted IS NOT TRUE AND s.status<>'cancelled'
   AND cardinality(c.contest_ids)>0 AND (d.checked_at IS NULL OR d.checked_at<=now()-interval '55 seconds')
  ORDER BY d.checked_at NULLS FIRST,s.date DESC,c.session_id,m.student_id LIMIT 60
 LOOP
  ctx:=csat_internal.sync_context(job.session_id,job.student_id);
  IF ctx IS NULL THEN CONTINUE; END IF;
  token:=gen_random_uuid();
  INSERT INTO csat_internal.oj_sync(session_id,student_id,lease,checked_at,binding)
   VALUES(job.session_id,job.student_id,token,now(),ctx)
   ON CONFLICT(session_id,student_id) DO UPDATE SET lease=excluded.lease,checked_at=now(),binding=excluded.binding;
  jobs:=jobs||jsonb_build_object('lease',token,'context',ctx);
 END LOOP;
 RETURN jobs;
END $$;
CREATE FUNCTION public.oj_sync_finish(p_lease uuid,p_as_of timestamptz,p_result jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE insufficient_privilege; END IF;
 UPDATE csat_internal.oj_sync d SET as_of=p_as_of,result=p_result
 WHERE d.lease=p_lease AND d.binding=csat_internal.sync_context(d.session_id,d.student_id)
 AND (p_result IS NULL OR (p_as_of IS NOT NULL AND (d.as_of IS NULL OR p_as_of>=d.as_of)));
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.oj_insight_selection(text,text[]),public.oj_sync_claim(uuid),
 public.oj_sync_finish(uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.oj_insight_selection(text,text[]),public.oj_sync_claim(uuid),
 public.oj_sync_finish(uuid,timestamptz,jsonb) TO service_role;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_53');
NOTIFY pgrst,'reload schema';
COMMIT;
