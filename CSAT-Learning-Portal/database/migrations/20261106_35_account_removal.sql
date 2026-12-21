-- Explicit admin archive / complete removal. Application cutover required.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261105_34') THEN RAISE EXCEPTION 'Apply migration 34 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261106_35') THEN RAISE EXCEPTION 'Migration 35 already applied'; END IF;
END $$;

CREATE TABLE csat_internal.account_removal_operations (
 request_id uuid PRIMARY KEY, actor_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('student','tutor','parent')),
 entity_id uuid NOT NULL, mode text NOT NULL CHECK(mode IN ('archive','hard')), revision integer,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','complete')),
 auth_targets jsonb NOT NULL DEFAULT '[]', avatar_paths jsonb NOT NULL DEFAULT '[]',
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE UNIQUE INDEX account_removal_one_pending ON csat_internal.account_removal_operations(kind,entity_id) WHERE state='pending';
CREATE TABLE csat_internal.account_removal_context (
 transaction_id bigint PRIMARY KEY, request_id uuid NOT NULL REFERENCES csat_internal.account_removal_operations,
 scope jsonb NOT NULL
);
ALTER TABLE csat_internal.account_removal_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE csat_internal.account_removal_context ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.account_removal_operations,csat_internal.account_removal_context FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.students ADD COLUMN deleted_at timestamptz;
ALTER TABLE public.sessions ADD COLUMN tutor_removed boolean NOT NULL DEFAULT false, ADD COLUMN attendance_removed boolean NOT NULL DEFAULT false;
ALTER TABLE public.session_roster_verifications ADD COLUMN removal_request_id uuid REFERENCES csat_internal.account_removal_operations;
ALTER TABLE public.session_roster_verifications DROP CONSTRAINT session_roster_verifications_student_ids_check;
ALTER TABLE public.session_roster_verifications ADD CONSTRAINT session_roster_verifications_student_ids_check
 CHECK(cardinality(student_ids)>0 OR removal_request_id IS NOT NULL);
ALTER TABLE public.class_tutor_history ALTER COLUMN tutor_id DROP NOT NULL;
ALTER TABLE public.billing_sessions ALTER COLUMN tutor_id DROP NOT NULL;
ALTER TABLE public.student_reviews ALTER COLUMN tutor_id DROP NOT NULL;

-- Authorship is a historical UUID snapshot, not ownership of a live Auth user.
-- Keep these immutable rows when their former author is completely removed.
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT c.conname,c.conrelid::regclass relation FROM pg_constraint c
 JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
 WHERE c.contype='f' AND c.confrelid='auth.users'::regclass AND cardinality(c.conkey)=1
 AND a.attname IN ('actor_id','created_by','updated_by')
 AND c.conrelid IN ('public.learning_templates'::regclass,'public.learning_history'::regclass,
 'public.review_corrections'::regclass,'public.review_email_runs'::regclass,'public.email_reconciliations'::regclass,'public.oj_connection_operations'::regclass,
 'public.oj_class_organizations'::regclass,'public.oj_session_contests'::regclass) LOOP
 EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',f.relation,f.conname);
 END LOOP;
END $$;

CREATE FUNCTION csat_internal.account_removal_write_allowed(t text,o jsonb,n jsonb,verb text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb; target text; kind text; mode text;
BEGIN
 SELECT x.scope INTO c FROM csat_internal.account_removal_context x WHERE transaction_id=txid_current();
 IF c IS NULL THEN RETURN false; END IF;
 target:=c->>'id';kind:=c->>'kind';mode:=c->>'mode';
 IF kind='student' AND mode='hard' THEN
  IF t IN ('student_fee_history','attendance_fee_verifications','session_attendance','billing_items','payments') THEN
   RETURN verb='DELETE' AND o->>'student_id'=target;
  ELSIF t='billing_adjustments' OR t='payment_events' THEN RETURN verb='DELETE' AND c->'payments' ? (o->>'payment_id');
  ELSIF t='review_corrections' THEN RETURN verb='DELETE' AND c->'reviews' ? (o->>'review_id');
  ELSIF t='learning_history' THEN RETURN verb='DELETE' AND c->'learning' ? (o->>'record_id');
  ELSIF t='session_roster_verifications' THEN
   RETURN (verb='DELETE' AND o->'student_ids' ? target AND (o->'student_ids')-target='[]'::jsonb) OR
    (verb='UPDATE' AND o->'student_ids' ? target AND n->'student_ids'=(o->'student_ids')-target AND
     n->>'removal_request_id'=c->>'requestId' AND o-ARRAY['student_ids','removal_request_id']=n-ARRAY['student_ids','removal_request_id']);
  ELSIF t='billing_sessions' THEN RETURN verb='UPDATE' AND c->'sessions' ? (o->>'session_id') AND
   o-ARRAY['tuition','csat','net']=n-ARRAY['tuition','csat','net'];
  ELSIF t='sessions' THEN RETURN verb='UPDATE' AND c->'sessions' ? (o->>'session_id') AND n->'attendance_removed'='true'::jsonb AND
   o-'attendance_removed'=n-'attendance_removed';
  END IF;
 ELSIF kind='tutor' THEN
  IF t='class_tutor_history' THEN RETURN verb='UPDATE' AND o->>'tutor_id'=target AND n->'tutor_id'='null'::jsonb AND o-'tutor_id'=n-'tutor_id';
  ELSIF mode='hard' AND t='sessions' THEN RETURN verb='UPDATE' AND o->>'tutor_id_snapshot'=target AND n->'tutor_id_snapshot'='null'::jsonb AND n->'tutor_removed'='true'::jsonb AND o-ARRAY['tutor_id_snapshot','tutor_removed']=n-ARRAY['tutor_id_snapshot','tutor_removed'];
  ELSIF mode='hard' AND t='billing_sessions' THEN RETURN verb='UPDATE' AND o->>'tutor_id'=target AND n->'tutor_id'='null'::jsonb AND
   n->>'tutor_name'='Gia sư đã xóa' AND o-ARRAY['tutor_id','tutor_name']=n-ARRAY['tutor_id','tutor_name'];
  END IF;
 END IF;
 RETURN false;
END $$;

-- Explicitly removed identities/rosters are valid historical snapshots, not unknown data.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('csat_internal.billing_snapshot(date,date,text,uuid)'::regprocedure);
 IF strpos(d,$old$coalesce(saved_tutor_name,tutor_name,'Không còn liên kết gia sư')$old$)=0 THEN RAISE EXCEPTION 'Unexpected billing snapshot; inspect before migration 35'; END IF;
 d:=replace(d,$old$coalesce(saved_tutor_name,tutor_name,'Không còn liên kết gia sư')$old$,
  $new$coalesce(saved_tutor_name,tutor_name,CASE WHEN tutor_removed THEN 'Gia sư đã xóa' ELSE 'Không còn liên kết gia sư' END)$new$);
 EXECUTE d;
 d:=pg_get_functiondef('public.close_billing_period(date,date,text,text,uuid,uuid[])'::regprocedure);
 IF strpos(d,'r.tutor_id_snapshot IS NULL')=0 OR strpos(d,'OR NOT EXISTS(SELECT 1 FROM public.session_attendance WHERE session_id=r.session_id)')=0 THEN
  RAISE EXCEPTION 'Unexpected close guard; inspect before migration 35'; END IF;
 d:=replace(d,'r.tutor_id_snapshot IS NULL','(r.tutor_id_snapshot IS NULL AND NOT r.tutor_removed)');
 d:=replace(d,'OR NOT EXISTS(SELECT 1 FROM public.session_attendance WHERE session_id=r.session_id)',
  'OR (NOT r.attendance_removed AND NOT EXISTS(SELECT 1 FROM public.session_attendance WHERE session_id=r.session_id))');
 EXECUTE d;
 d:=pg_get_functiondef('public.admin_class_reviews(uuid,text)'::regprocedure);
 IF strpos(d,$old$'tutor_name',t.name,$old$)=0 THEN RAISE EXCEPTION 'Unexpected admin review reader; inspect before migration 35'; END IF;
 d:=replace(d,$old$'tutor_name',t.name,$old$,$new$'tutor_name',coalesce(t.name,'Gia sư đã xóa'),$new$);EXECUTE d;
 d:=pg_get_functiondef('public.parent_learning_portal(text,uuid,text,integer)'::regprocedure);
 IF strpos(d,$old$'tutors',jsonb_build_object('name',t.name)$old$)=0 THEN RAISE EXCEPTION 'Unexpected parent review reader; inspect before migration 35'; END IF;
 d:=replace(d,$old$'tutors',jsonb_build_object('name',t.name)$old$,$new$'tutors',jsonb_build_object('name',coalesce(t.name,'Gia sư đã xóa'))$new$);EXECUTE d;
END $$;
REVOKE ALL ON FUNCTION csat_internal.account_removal_write_allowed(text,jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;

-- The exception is backed by a private transaction context, never by a caller-set GUC.
DO $$ DECLARE sig text; d text; BEGIN
 FOREACH sig IN ARRAY ARRAY['csat_internal.immutable_record()','csat_internal.protect_financial_history()'] LOOP
  d:=replace(pg_get_functiondef(sig::regprocedure),E'\r\n',E'\n');
  IF (length(d)-length(replace(d,E'BEGIN\n','')))<>length(E'BEGIN\n') THEN
   RAISE EXCEPTION 'Unexpected historical guard %; inspect before migration 35',sig; END IF;
  d:=replace(d,E'BEGIN\n',E'BEGIN\n IF csat_internal.account_removal_write_allowed(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW),TG_OP) THEN\n  IF TG_OP=''DELETE'' THEN RETURN OLD; ELSE RETURN NEW; END IF;\n END IF;\n');
  EXECUTE d;
 END LOOP;
END $$;

CREATE FUNCTION csat_internal.account_removal_json(p_request uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('requestId',request_id,'kind',kind,'id',entity_id,'mode',mode,'state',state,
 'authTargets',auth_targets,'avatarPaths',avatar_paths) FROM csat_internal.account_removal_operations WHERE request_id=p_request
$$;
REVOKE ALL ON FUNCTION csat_internal.account_removal_json(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION csat_internal.parent_identity_allowed(actor uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM auth.users u WHERE u.id=actor AND (u.banned_until IS NULL OR u.banned_until<=now())
 AND coalesce(u.raw_app_meta_data->>'role','parent')='parent'
 AND (u.raw_app_meta_data->>'provider'='google' OR coalesce(u.raw_app_meta_data->'providers','[]'::jsonb)?'google'))
 AND NOT EXISTS(SELECT FROM csat_internal.account_removal_operations op,jsonb_array_elements(op.auth_targets) t
 WHERE op.state='pending' AND t->>'uid'=actor::text)
$$;

CREATE FUNCTION csat_internal.guard_pending_auth_removal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t jsonb;
BEGIN
 SELECT x INTO t FROM csat_internal.account_removal_operations op,jsonb_array_elements(op.auth_targets) x
 WHERE op.state='pending' AND x->>'uid'=OLD.id::text AND x->>'action'=CASE WHEN TG_OP='DELETE' THEN 'delete' ELSE 'ban' END LIMIT 1;
 IF t IS NOT NULL AND (coalesce(OLD.raw_app_meta_data->>'role','parent')<>t->>'role' OR
  coalesce(OLD.raw_app_meta_data->>'role','parent')='admin' OR
  (TG_OP='UPDATE' AND coalesce(NEW.raw_app_meta_data->>'role','parent')<>t->>'role') OR
  (TG_OP='DELETE' AND EXISTS(SELECT FROM public.tutors WHERE auth_uid=OLD.id))) THEN
  RAISE EXCEPTION 'Danh tính đã thay đổi; không xóa tài khoản nhân sự khác.' USING ERRCODE='42501';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION csat_internal.guard_pending_auth_removal() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guard_pending_portal_removal BEFORE DELETE OR UPDATE OF banned_until ON auth.users FOR EACH ROW EXECUTE FUNCTION csat_internal.guard_pending_auth_removal();
CREATE FUNCTION csat_internal.guard_parent_identity_removal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT FROM csat_internal.account_removal_operations op,jsonb_array_elements(op.auth_targets) x
  WHERE op.state='pending' AND x->>'uid'=NEW.auth_uid::text) THEN
  RAISE EXCEPTION 'Danh tính đang được thu hồi; không tạo lại liên kết.' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.guard_parent_identity_removal() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guard_parent_identity_removal BEFORE INSERT OR UPDATE ON public.parent_identity_links FOR EACH ROW EXECUTE FUNCTION csat_internal.guard_parent_identity_removal();

-- Archived students remain in past rosters; never introduce them into future lessons.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('csat_internal.session_roster(uuid)'::regprocedure);
 IF strpos(d,'SELECT unnest(student_ids) FROM verified')=0 OR strpos(d,'FROM public.sessions s JOIN public.class_enrollments e USING(class_id)')=0
  OR strpos(d,'WHERE s.session_id=sid AND s.billing_period IS NULL')=0 THEN RAISE EXCEPTION 'Unexpected session roster; inspect before migration 35'; END IF;
 d:=replace(d,'SELECT unnest(student_ids) FROM verified',
  'SELECT v FROM verified CROSS JOIN unnest(student_ids) v WHERE NOT EXISTS(SELECT FROM public.students st,public.sessions ss WHERE st.student_id=v AND ss.session_id=sid AND st.deleted_at IS NOT NULL AND ss.status=''scheduled'' AND (ss.date+ss.start_time) AT TIME ZONE ''Asia/Ho_Chi_Minh''>=st.deleted_at)');
 d:=replace(d,'FROM public.sessions s JOIN public.class_enrollments e USING(class_id)',
  'FROM public.sessions s JOIN public.class_enrollments e USING(class_id) JOIN public.students st ON st.student_id=e.student_id');
 d:=replace(d,'WHERE s.session_id=sid AND s.billing_period IS NULL',
  'WHERE s.session_id=sid AND s.billing_period IS NULL AND NOT(st.deleted_at IS NOT NULL AND s.status=''scheduled'' AND (s.date+s.start_time) AT TIME ZONE ''Asia/Ho_Chi_Minh''>=st.deleted_at)');
 EXECUTE d;
END $$;

-- Retire the old soft-delete bypass; archived profiles cannot silently recreate contacts.
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.admin_save_student(uuid,jsonb,integer)'::regprocedure);
 IF strpos(d,'n:=jsonb_populate_record(s,p_data);')=0 THEN RAISE EXCEPTION 'Unexpected student writer; inspect before migration 35'; END IF;
 d:=replace(d,'n:=jsonb_populate_record(s,p_data);',
  'IF p_data ? ''is_deleted'' OR s.is_deleted IS TRUE THEN RAISE EXCEPTION ''Dùng thao tác Lưu trữ hoặc Xóa hoàn toàn.'' USING ERRCODE=''22023''; END IF; n:=jsonb_populate_record(s,p_data);');
 EXECUTE d;
 -- Existing class writes share the accounting lock; ensure they cannot enroll archived students.
 d:=pg_get_functiondef('csat_internal.manage_class_core(text,uuid,jsonb,uuid)'::regprocedure);
 IF strpos(d,'student:=(x->>''student_id'')::uuid;fee:=')=0 OR strpos(d,'student:=(p_data->>''student_id'')::uuid;fee:=(p_data->>''tuition_fee_per_session'')::numeric;')=0 THEN
  RAISE EXCEPTION 'Unexpected enrollment writer; inspect before migration 35'; END IF;
 d:=replace(d,'student:=(x->>''student_id'')::uuid;fee:=',
  'student:=(x->>''student_id'')::uuid; IF NOT EXISTS(SELECT FROM public.students WHERE student_id=student AND is_deleted IS NOT TRUE) THEN RAISE EXCEPTION ''Học sinh không hoạt động.'' USING ERRCODE=''22023''; END IF; fee:=');
 d:=replace(d,'student:=(p_data->>''student_id'')::uuid;fee:=(p_data->>''tuition_fee_per_session'')::numeric;',
  'student:=(p_data->>''student_id'')::uuid;fee:=(p_data->>''tuition_fee_per_session'')::numeric; IF NOT EXISTS(SELECT FROM public.students WHERE student_id=student AND is_deleted IS NOT TRUE) THEN RAISE EXCEPTION ''Học sinh không hoạt động.'' USING ERRCODE=''22023''; END IF;');
 EXECUTE d;
END $$;

CREATE FUNCTION public.admin_start_account_removal(p_kind text,p_id uuid,p_mode text,p_request_id uuid,p_revision integer DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE op csat_internal.account_removal_operations; targets jsonb:='[]'; avatars jsonb:='[]'; scope jsonb;
 parents uuid[]:='{}'; uids uuid[]:='{}'; uid uuid; cid uuid; previous integer;
 today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date; authrole text;
BEGIN
 PERFORM csat_internal.require_admin();
 IF NOT EXISTS(SELECT FROM auth.users WHERE id=auth.uid() AND raw_app_meta_data->>'role'='admin' AND (banned_until IS NULL OR banned_until<=now())) THEN RAISE EXCEPTION 'Cần admin hoạt động.' USING ERRCODE='42501'; END IF;
 IF p_kind NOT IN ('student','tutor','parent') OR p_mode NOT IN ('archive','hard') OR p_kind IS NULL OR p_mode IS NULL OR p_id IS NULL OR p_request_id IS NULL OR (p_kind='parent' AND p_mode<>'hard') THEN
  RAISE EXCEPTION 'Thao tác xóa không hợp lệ.' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(20260908,1); PERFORM pg_advisory_xact_lock(7100030);
 SELECT * INTO op FROM csat_internal.account_removal_operations WHERE request_id=p_request_id FOR UPDATE;
 IF FOUND THEN
  IF (op.kind,op.entity_id,op.mode,op.revision) IS DISTINCT FROM (p_kind,p_id,p_mode,p_revision) THEN RAISE EXCEPTION 'Mã yêu cầu đã dùng cho thao tác khác.' USING ERRCODE='23505'; END IF;
  RETURN csat_internal.account_removal_json(op.request_id);
 END IF;
 SELECT * INTO op FROM csat_internal.account_removal_operations WHERE kind=p_kind AND entity_id=p_id AND state='pending' FOR UPDATE;
 IF FOUND THEN
  IF op.mode<>p_mode THEN RAISE EXCEPTION 'Hoàn tất thao tác đang chờ trước.' USING ERRCODE='40001'; END IF;
  RETURN csat_internal.account_removal_json(op.request_id);
 END IF;
 IF p_kind='student' THEN
  SELECT revision INTO previous FROM public.students WHERE student_id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy học sinh.' USING ERRCODE='P0002'; END IF;
  IF previous IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Hồ sơ đã thay đổi. Tải lại.' USING ERRCODE='40001'; END IF;
  SELECT coalesce(array_agg(parent_id),'{}') INTO parents FROM public.parent_student_links WHERE student_id=p_id;
 ELSIF p_kind='parent' THEN
  SELECT revision INTO previous FROM public.parent_accounts WHERE parent_id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy phụ huynh.' USING ERRCODE='P0002'; END IF;
  IF previous IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Hồ sơ đã thay đổi. Tải lại.' USING ERRCODE='40001'; END IF;
  parents:=ARRAY[p_id];
 ELSE
  SELECT auth_uid INTO uid FROM public.tutors WHERE tutor_id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy gia sư.' USING ERRCODE='P0002'; END IF;
  SELECT raw_app_meta_data->>'role' INTO authrole FROM auth.users WHERE id=uid FOR UPDATE;
  IF FOUND AND (authrole IS DISTINCT FROM 'tutor' OR uid=auth.uid()) THEN RAISE EXCEPTION 'Không xóa tài khoản quản trị hoặc nhân sự khác.' USING ERRCODE='42501'; END IF;
  targets:=jsonb_build_array(jsonb_build_object('uid',uid,'role','tutor','action',CASE WHEN p_mode='hard' THEN 'delete' ELSE 'ban' END));
  IF p_mode='hard' THEN SELECT coalesce(jsonb_agg(path ORDER BY path),'[]') INTO avatars FROM public.tutor_avatar_assets WHERE tutor_id=p_id; END IF;
 END IF;
 SELECT coalesce(array_agg(DISTINCT x),'{}') INTO uids FROM (
  SELECT i.auth_uid x FROM public.parent_identity_links i WHERE parent_id=ANY(parents)
  UNION SELECT a.auth_uid FROM public.parent_accounts a WHERE parent_id=ANY(parents)
  UNION SELECT a.legacy_auth_uid FROM public.parent_accounts a WHERE parent_id=ANY(parents)
  UNION SELECT a.auth_uid FROM csat_internal.parent_auth_provisioning a WHERE parent_id=ANY(parents)) q WHERE x IS NOT NULL;
 FOREACH uid IN ARRAY uids LOOP
  SELECT coalesce(raw_app_meta_data->>'role','parent') INTO authrole FROM auth.users WHERE id=uid FOR UPDATE;
  IF FOUND AND (authrole<>'parent' OR uid=auth.uid() OR EXISTS(SELECT FROM public.tutors WHERE auth_uid=uid)) THEN
   RAISE EXCEPTION 'Liên kết chứa tài khoản nhân sự; không xóa nhầm Auth.' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT FROM public.parent_identity_links WHERE auth_uid=uid AND NOT(parent_id=ANY(parents))) OR
   EXISTS(SELECT FROM public.parent_accounts WHERE (auth_uid=uid OR legacy_auth_uid=uid) AND NOT(parent_id=ANY(parents))) THEN
   RAISE EXCEPTION 'Danh tính Auth không thuộc riêng hồ sơ cần xóa.' USING ERRCODE='42501'; END IF;
  targets:=targets||jsonb_build_array(jsonb_build_object('uid',uid,'role','parent','action','delete'));
 END LOOP;
 INSERT INTO csat_internal.account_removal_operations(request_id,actor_id,kind,entity_id,mode,revision,auth_targets,avatar_paths)
 VALUES(p_request_id,auth.uid(),p_kind,p_id,p_mode,p_revision,targets,avatars);
 scope:=jsonb_build_object('kind',p_kind,'id',p_id,'mode',p_mode,'requestId',p_request_id,
 'payments',coalesce((SELECT jsonb_agg(payment_id) FROM public.payments WHERE student_id=p_id),'[]'),
 'reviews',coalesce((SELECT jsonb_agg(review_id) FROM public.student_reviews WHERE student_id=p_id),'[]'),
 'learning',coalesce((SELECT jsonb_agg(record_id) FROM public.learning_records WHERE student_id=p_id),'[]'),
 'sessions',coalesce((SELECT jsonb_agg(session_id) FROM (
  SELECT session_id FROM public.billing_items WHERE student_id=p_id
  UNION SELECT session_id FROM public.session_attendance WHERE student_id=p_id
  UNION SELECT session_id FROM public.session_roster_verifications WHERE p_id=ANY(student_ids)
  UNION SELECT s.session_id FROM public.sessions s WHERE EXISTS(
   SELECT FROM public.class_enrollments e WHERE e.class_id=s.class_id AND e.student_id=p_id)
   AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_id)
 ) affected),'[]'));
 INSERT INTO csat_internal.account_removal_context VALUES(txid_current(),p_request_id,scope);
 -- Parent cleanup is shared by parent deletion and both student actions.
 UPDATE public.students SET parent_number=NULL,parent_name=NULL,parent_link=NULL,revision=revision+1
 WHERE student_id IN(SELECT student_id FROM public.parent_student_links WHERE parent_id=ANY(parents));
 DELETE FROM public.parent_lookup_sessions WHERE parent_id=ANY(parents);
 DELETE FROM public.parent_identity_links WHERE parent_id=ANY(parents);
 DELETE FROM public.parent_student_links WHERE parent_id=ANY(parents);
 DELETE FROM csat_internal.parent_auth_provisioning WHERE parent_id=ANY(parents);
 DELETE FROM public.parent_accounts WHERE parent_id=ANY(parents);
 -- Nullable editor pointers are not ownership; their before values remain in audit.
 UPDATE public.parent_identity_links SET updated_by=NULL WHERE updated_by IN(SELECT (x->>'uid')::uuid FROM jsonb_array_elements(targets) x);
 UPDATE public.parent_accounts SET updated_by=NULL WHERE updated_by IN(SELECT (x->>'uid')::uuid FROM jsonb_array_elements(targets) x);
 IF p_kind='student' AND p_mode='archive' THEN
  UPDATE public.students SET is_deleted=true,deleted_at=coalesce(deleted_at,clock_timestamp()),parent_number=NULL,parent_name=NULL,parent_link=NULL,revision=revision+1 WHERE student_id=p_id;
  UPDATE public.class_students SET status='dropped' WHERE student_id=p_id;
  UPDATE public.class_enrollments SET left_on=greatest(joined_on,today) WHERE student_id=p_id AND left_on IS NULL;
 ELSIF p_kind='student' THEN
  DELETE FROM public.billing_adjustments WHERE payment_id IN(SELECT jsonb_array_elements_text(scope->'payments')::uuid);
  DELETE FROM public.payment_events WHERE payment_id IN(SELECT jsonb_array_elements_text(scope->'payments')::uuid);
  DELETE FROM public.billing_items WHERE student_id=p_id;
  DELETE FROM csat_internal.legacy_payments WHERE payment_id IN(SELECT jsonb_array_elements_text(scope->'payments')::uuid);
  DELETE FROM public.payments WHERE student_id=p_id;
  DELETE FROM public.session_attendance WHERE student_id=p_id;
  UPDATE public.sessions SET attendance_removed=true WHERE scope->'sessions' ? session_id::text;
  DELETE FROM public.review_corrections WHERE review_id IN(SELECT jsonb_array_elements_text(scope->'reviews')::uuid);
  DELETE FROM public.student_reviews WHERE student_id=p_id;
  DELETE FROM public.learning_history WHERE record_id IN(SELECT jsonb_array_elements_text(scope->'learning')::uuid);
  DELETE FROM public.learning_records WHERE student_id=p_id;
  DELETE FROM public.attendance_fee_verifications WHERE student_id=p_id;
  UPDATE public.session_roster_verifications SET student_ids=array_remove(student_ids,p_id),removal_request_id=p_request_id WHERE p_id=ANY(student_ids);
  DELETE FROM public.oj_connection_operations WHERE student_id=p_id;
  DELETE FROM public.student_oj_accounts WHERE student_id=p_id;
  IF to_regclass('public.oj_links') IS NOT NULL THEN
   EXECUTE 'DELETE FROM public.oj_link_outbox WHERE kind=''student'' AND portal_id=$1' USING p_id;
   EXECUTE 'DELETE FROM public.oj_target_claims WHERE kind=''student'' AND portal_id=$1' USING p_id;
   EXECUTE 'DELETE FROM public.oj_links WHERE kind=''student'' AND portal_id=$1' USING p_id;
  END IF;
  DELETE FROM public.student_fee_history WHERE student_id=p_id;
  DELETE FROM public.class_enrollments WHERE student_id=p_id;
  DELETE FROM public.class_students WHERE student_id=p_id;
  UPDATE public.billing_sessions b SET tuition=x.tuition,csat=CASE WHEN x.tuition>0 THEN b.csat_rate ELSE 0 END,
   net=x.tuition-CASE WHEN x.tuition>0 THEN b.csat_rate ELSE 0 END
  FROM (SELECT b.session_id,coalesce(sum(i.amount),0) tuition FROM public.billing_sessions b LEFT JOIN public.billing_items i USING(session_id)
   WHERE scope->'sessions' ? b.session_id::text GROUP BY b.session_id) x WHERE b.session_id=x.session_id;
  DELETE FROM public.students WHERE student_id=p_id;
 ELSIF p_kind='tutor' THEN
  UPDATE public.tutors SET is_deleted=true,status='inactive' WHERE tutor_id=p_id;
  -- NULL is an explicit unassignment marker and must not resurrect the preceding tutor.
  UPDATE public.class_tutor_history SET tutor_id=NULL WHERE tutor_id=p_id AND effective_from>=today;
  FOR cid IN SELECT class_id FROM public.classes WHERE csat_internal.tutor_on(class_id,today)=p_id LOOP
   INSERT INTO public.class_tutor_history(class_id,effective_from,tutor_id,source,reason,actor_id)
    VALUES(cid,today,NULL,'change','Gia sư đã lưu trữ hoặc xóa',auth.uid());
  END LOOP;
  UPDATE public.classes SET tutor_id=NULL WHERE tutor_id=p_id;
  UPDATE public.sessions SET status='cancelled' WHERE tutor_id_snapshot=p_id AND status='scheduled' AND billing_period IS NULL
   AND (date+start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>=clock_timestamp() AND NOT EXISTS(SELECT FROM public.session_attendance a WHERE a.session_id=sessions.session_id);
  IF p_mode='hard' THEN
   UPDATE public.class_tutor_history SET tutor_id=NULL WHERE tutor_id=p_id;
   UPDATE public.sessions SET tutor_id_snapshot=NULL,tutor_removed=true WHERE tutor_id_snapshot=p_id;
   UPDATE public.billing_sessions SET tutor_id=NULL,tutor_name='Gia sư đã xóa' WHERE tutor_id=p_id;
   UPDATE public.student_reviews SET tutor_id=NULL WHERE tutor_id=p_id;
   DELETE FROM public.tutor_public_profiles WHERE tutor_id=p_id;
   DELETE FROM public.tutor_avatar_assets WHERE tutor_id=p_id;
   DELETE FROM public.tutors WHERE tutor_id=p_id;
  END IF;
 END IF;
 INSERT INTO public.business_audit_events(entity_table,entity_id,operation,actor_id,actor_role,after_data)
 VALUES('account_removal',p_id::text,p_mode,auth.uid(),'admin',jsonb_build_object('requestId',p_request_id,'kind',p_kind,'mode',p_mode));
 DELETE FROM csat_internal.account_removal_context WHERE transaction_id=txid_current();
 RETURN csat_internal.account_removal_json(p_request_id);
END $$;

CREATE FUNCTION public.account_removal_operation(p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 PERFORM csat_internal.require_admin();
 r:=csat_internal.account_removal_json(p_request_id);
 IF r IS NULL THEN RAISE EXCEPTION 'Không tìm thấy thao tác.' USING ERRCODE='P0002'; END IF;
 RETURN r;
END $$;
CREATE FUNCTION public.finish_account_removal(p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE op csat_internal.account_removal_operations; t jsonb;
BEGIN
 IF coalesce(auth.jwt()->>'role','')<>'service_role' THEN RAISE EXCEPTION 'Service only' USING ERRCODE='42501'; END IF;
 SELECT * INTO op FROM csat_internal.account_removal_operations WHERE request_id=p_request_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy thao tác.' USING ERRCODE='P0002'; END IF;
 FOR t IN SELECT * FROM jsonb_array_elements(op.auth_targets) LOOP
  IF EXISTS(SELECT FROM auth.users WHERE id=(t->>'uid')::uuid AND
    (t->>'action'='delete' OR banned_until IS NULL OR banned_until<=now())) THEN
   RAISE EXCEPTION 'Chưa hoàn tất thu hồi Auth.' USING ERRCODE='23514'; END IF;
 END LOOP;
 UPDATE csat_internal.account_removal_operations SET state='complete',completed_at=coalesce(completed_at,now()) WHERE request_id=p_request_id;
 RETURN csat_internal.account_removal_json(p_request_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_start_account_removal(text,uuid,text,uuid,integer),public.account_removal_operation(uuid),public.finish_account_removal(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_start_account_removal(text,uuid,text,uuid,integer),public.account_removal_operation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finish_account_removal(uuid) TO service_role;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261106_35');
NOTIFY pgrst,'reload schema';
COMMIT;
