-- Forward-only fixes. Existing settings, profiles, templates and financial history are preserved.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261107_37') THEN RAISE EXCEPTION 'Apply 37 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261109_38') THEN RAISE EXCEPTION 'Migration 38 already applied'; END IF;
END $$;

REVOKE ALL ON public.tutor_avatar_assets FROM service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.tutor_avatar_assets TO service_role;
ALTER POLICY tutor_read_own_profile ON public.tutor_public_profiles USING(tutor_id=public.current_tutor_id());

DO $$ DECLARE d text; anchor text:='t.auth_uid IS DISTINCT FROM auth.uid()'; BEGIN
 d:=pg_get_functiondef('public.save_tutor_profile(uuid,integer,jsonb)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected profile writer'; END IF;
 EXECUTE replace(d,anchor,'t.tutor_id IS DISTINCT FROM public.current_tutor_id()');
END $$;

-- Published reviews are append-only, including for admin. Only the private,
-- transaction-bound removal scope from migration 35 permits deletion/anonymisation.
DO $$ DECLARE d text; anchor text:=$a$  ELSIF t='review_corrections' THEN$a$; BEGIN
 d:=pg_get_functiondef('csat_internal.account_removal_write_allowed(text,jsonb,jsonb,text)'::regprocedure);
 IF strpos(d,anchor)=0 OR strpos(d,$a$  IF t='class_tutor_history' THEN$a$)=0 THEN RAISE EXCEPTION 'Unexpected removal scope'; END IF;
 d:=replace(d,anchor,$a$  ELSIF t='student_reviews' THEN RETURN verb='DELETE' AND o->>'student_id'=target;
  ELSIF t='review_corrections' THEN$a$);
 d:=replace(d,$a$  IF t='class_tutor_history' THEN$a$,$a$  IF t='student_reviews' THEN RETURN mode='hard' AND verb='UPDATE' AND o->>'tutor_id'=target AND n->'tutor_id'='null'::jsonb AND o-ARRAY['tutor_id','updated_at']=n-ARRAY['tutor_id','updated_at'];
  ELSIF t='class_tutor_history' THEN$a$);
 EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.guard_student_review_write() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP IN ('UPDATE','DELETE') AND OLD.review_status='published' THEN
  IF NOT csat_internal.account_removal_write_allowed(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW),TG_OP) THEN
   RAISE EXCEPTION 'Nhận xét đã công bố được giữ nguyên. Dùng đính chính hoặc Xóa hoàn toàn.' USING ERRCODE='42501';
  END IF;
 ELSIF TG_OP='UPDATE' AND public.is_admin() IS NOT TRUE THEN
  IF NEW.review_id IS DISTINCT FROM OLD.review_id OR NEW.tutor_id IS DISTINCT FROM OLD.tutor_id
   OR NEW.class_id IS DISTINCT FROM OLD.class_id OR NEW.student_id IS DISTINCT FROM OLD.student_id
   OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'Cannot change review ownership.' USING ERRCODE='42501';
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 NEW.updated_at:=clock_timestamp();
 IF TG_OP='INSERT' THEN NEW.created_at:=NEW.updated_at; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.guard_student_review_write() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER guard_student_review_write ON public.student_reviews;
CREATE TRIGGER guard_student_review_write BEFORE INSERT OR UPDATE OR DELETE ON public.student_reviews
 FOR EACH ROW EXECUTE FUNCTION public.guard_student_review_write();

-- One authority for listing and collecting original AND adjustment-created invoices.
-- Reject any inconsistent student/class/period relation, rather than authorising
-- an invoice merely because it contains one valid line.
CREATE FUNCTION csat_internal.tutor_can_collect(pid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM public.payments p WHERE p.payment_id=pid
  AND public.is_current_class_tutor(p.class_id)
  AND EXISTS(SELECT FROM public.billing_items i WHERE i.payment_id=pid
   UNION ALL SELECT FROM public.billing_adjustments a WHERE a.payment_id=pid)
  AND NOT EXISTS(
   SELECT FROM public.billing_items i JOIN public.billing_sessions b USING(session_id)
   JOIN public.billing_periods bp USING(period_id)
   WHERE (i.payment_id=pid OR EXISTS(SELECT FROM public.billing_adjustments a WHERE a.item_id=i.item_id AND a.payment_id=pid))
    AND (b.class_id IS DISTINCT FROM p.class_id OR i.student_id IS DISTINCT FROM p.student_id OR bp.label IS DISTINCT FROM p.billing_period)))
$$;
REVOKE ALL ON FUNCTION csat_internal.tutor_can_collect(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.tutor_payment_accounts() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Chưa đăng nhập.' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('payment_id',p.payment_id,'student_name',s.name,'class_name',c.name,'period',p.billing_period,
  'amount',p.amount,'balance',csat_internal.payment_balance(p.payment_id)) ORDER BY p.created_at DESC,p.payment_id)
  FROM public.payments p JOIN public.classes c USING(class_id) JOIN public.students s USING(student_id)
  WHERE csat_internal.tutor_can_collect(p.payment_id)),'[]'::jsonb);
END $$;
CREATE OR REPLACE FUNCTION public.tutor_record_receipt(p_payment_id uuid,p_request_id uuid,p_expected_balance numeric) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(20260908,1);
 PERFORM 1 FROM public.payments WHERE payment_id=p_payment_id FOR UPDATE;
 IF auth.uid() IS NULL OR csat_internal.tutor_can_collect(p_payment_id) IS NOT TRUE THEN
  RAISE EXCEPTION 'Không có quyền thu chứng từ này.' USING ERRCODE='42501'; END IF;
 IF p_expected_balance IS NULL OR p_expected_balance::text IN ('NaN','Infinity','-Infinity') OR p_expected_balance<=0 THEN
  RAISE EXCEPTION 'Chỉ ghi nhận toàn bộ khoản còn đóng.' USING ERRCODE='22023'; END IF;
 RETURN csat_internal.record_payment_event(p_payment_id,p_request_id,p_expected_balance,'Gia sư ghi nhận đã thu',NULL);
END $$;

-- numeric NaN compares greater than all finite numbers in PostgreSQL. >= 0 is
-- insufficient. Preserve nullable snapshots, zero fees and signed ledger deltas.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT * FROM (VALUES
  ('classes','csat_fee_per_session'),('class_students','tuition_fee_per_session'),
  ('sessions','csat_fee_snapshot'),('session_attendance','tuition_fee_snapshot'),
  ('payments','amount'),('class_fee_history','fee'),('student_fee_history','fee'),
  ('attendance_fee_verifications','fee'),('billing_sessions','tuition'),('billing_sessions','csat_rate'),
  ('billing_sessions','csat'),('billing_sessions','net'),('billing_items','fee'),('billing_items','amount'),
  ('billing_adjustments','corrected_fee'),('billing_adjustments','tuition_delta'),
  ('billing_adjustments','csat_delta'),('billing_adjustments','net_delta'),('payment_events','amount')
 ) t(tab,col) LOOP
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%I::text NOT IN (''NaN'',''Infinity'',''-Infinity''))',r.tab,r.col||'_finite',r.col);
 END LOOP;
END $$;
DO $$ DECLARE sig text; d text; BEGIN
 FOREACH sig IN ARRAY ARRAY['csat_internal.manage_class_core(text,uuid,jsonb,uuid)',
  'public.preview_billing_adjustment(uuid,public.attendance_status,numeric,uuid)',
  'public.record_payment_event(uuid,uuid,numeric,text,uuid)',
  'csat_internal.record_payment_event(uuid,uuid,numeric,text,uuid)'] LOOP
  d:=pg_get_functiondef(sig::regprocedure);
  IF sig LIKE '%manage_class%' THEN
   IF strpos(d,'fee<0')=0 THEN RAISE EXCEPTION 'Unexpected class fee guard'; END IF;
   d:=replace(d,'fee<0','fee::text IN (''NaN'',''Infinity'',''-Infinity'') OR fee<0');
  ELSIF sig LIKE '%preview_billing%' THEN
   IF strpos(d,'p_fee<0')=0 THEN RAISE EXCEPTION 'Unexpected adjustment fee guard'; END IF;
   d:=replace(d,'p_fee<0','p_fee::text IN (''NaN'',''Infinity'',''-Infinity'') OR p_fee<0');
  ELSE
   IF strpos(d,'payload:=jsonb_build_object')=0 THEN RAISE EXCEPTION 'Unexpected payment writer'; END IF;
   d:=replace(d,'payload:=jsonb_build_object',E'IF p_expected_balance IS NULL OR p_expected_balance::text IN (''NaN'',''Infinity'',''-Infinity'') THEN RAISE EXCEPTION ''Công nợ không hợp lệ.'' USING ERRCODE=''22023''; END IF;\n  payload:=jsonb_build_object');
  END IF;
  EXECUTE d;
 END LOOP;
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261109_38');
NOTIFY pgrst,'reload schema';
COMMIT;
