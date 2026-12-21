BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $$ BEGIN
 IF (SELECT max(version) FROM csat_internal.schema_migrations) IS DISTINCT FROM '20261114_43' THEN
  RAISE EXCEPTION 'Migration 45 requires registry at 43 (44 was withdrawn)';
 END IF;
END $$;

-- Existing rows and old app instances cannot attest to a validated network address.
ALTER TABLE public.consultation_requests ADD COLUMN source_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.consultation_requests ALTER COLUMN source_verified SET DEFAULT
 coalesce(nullif(current_setting('request.headers',true),'')::json->>'x-csat-verified-source'='1', false);

CREATE TABLE csat_internal.registration_source_blocks (
 source_hash text PRIMARY KEY,
 blocked_until timestamptz NOT NULL
);
REVOKE ALL ON csat_internal.registration_source_blocks FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION csat_internal.check_registration_source(p_source text) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE seconds integer;
BEGIN
 SELECT ceil(extract(epoch FROM blocked_until-clock_timestamp()))::integer INTO seconds
 FROM csat_internal.registration_source_blocks WHERE source_hash=p_source AND blocked_until>clock_timestamp();
 IF seconds>0 THEN
  RAISE EXCEPTION 'Registration temporarily limited' USING ERRCODE='P0450', DETAIL=seconds::text;
 END IF;
END $$;
REVOKE ALL ON FUNCTION csat_internal.check_registration_source(text) FROM PUBLIC,anon,authenticated,service_role;

-- Existing RPC already serializes submissions by source after its idempotency check.
DO $$
DECLARE
 definition text:=pg_get_functiondef('public.submit_registration(uuid,jsonb,text)'::regprocedure);
 anchor constant text:=$s$PERFORM pg_advisory_xact_lock(hashtextextended('consultation-source:'||p_source_hash,0));$s$;
BEGIN
 IF strpos(definition,anchor)=0 THEN RAISE EXCEPTION 'Unexpected registration source lock'; END IF;
 EXECUTE replace(definition,anchor,anchor||E'\n PERFORM csat_internal.check_registration_source(p_source_hash);');
END $$;

CREATE FUNCTION public.admin_registration_source(p_id uuid,p_action text,p_hours integer DEFAULT NULL,p_expected_until timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE source text; verified boolean; active_until timestamptz; new_until timestamptz;
BEGIN
 PERFORM csat_internal.require_admin();
 SELECT source_hash,source_verified INTO source,verified FROM public.consultation_requests WHERE request_id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy đơn.' USING ERRCODE='P0002'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('status','block','unblock') THEN
  RAISE EXCEPTION 'Thao tác không hợp lệ.' USING ERRCODE='22023';
 END IF;
 IF NOT verified THEN
  IF p_action='status' THEN RETURN jsonb_build_object('available',false); END IF;
  RAISE EXCEPTION 'Đơn này chưa xác định được nguồn gửi.' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('consultation-source:'||source,0));
 SELECT blocked_until INTO active_until FROM csat_internal.registration_source_blocks
 WHERE source_hash=source AND blocked_until>clock_timestamp();
 IF p_action='status' THEN RETURN jsonb_build_object('available',true,'until',active_until); END IF;
 IF active_until IS DISTINCT FROM p_expected_until THEN
  RAISE EXCEPTION 'Trạng thái chặn đã thay đổi. Vui lòng tải lại.' USING ERRCODE='40001';
 END IF;
 IF p_action='block' THEN
  IF p_hours IS NULL OR p_hours NOT IN (24,168) OR active_until IS NOT NULL THEN
   RAISE EXCEPTION 'Chọn thời hạn 24 giờ hoặc 7 ngày cho nguồn chưa chặn.' USING ERRCODE='22023';
  END IF;
  new_until:=clock_timestamp()+make_interval(hours=>p_hours);
  INSERT INTO csat_internal.registration_source_blocks VALUES(source,new_until)
  ON CONFLICT(source_hash) DO UPDATE SET blocked_until=excluded.blocked_until;
 ELSE
  IF active_until IS NULL THEN RETURN jsonb_build_object('available',true,'until',NULL); END IF;
  DELETE FROM csat_internal.registration_source_blocks WHERE source_hash=source;
 END IF;
 INSERT INTO public.business_audit_events(entity_table,entity_id,operation,actor_id,actor_role,before_data,after_data)
 VALUES('consultation_requests',p_id::text,'source_'||p_action,auth.uid(),'admin',
  jsonb_build_object('until',active_until),jsonb_build_object('until',new_until));
 RETURN jsonb_build_object('available',true,'until',new_until);
END $$;
REVOKE ALL ON FUNCTION public.admin_registration_source(uuid,text,integer,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_registration_source(uuid,text,integer,timestamptz) TO authenticated;

INSERT INTO csat_internal.schema_migrations(version) VALUES('20261130_45');
NOTIFY pgrst,'reload schema';
COMMIT;
