BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF (SELECT max(version) FROM csat_internal.schema_migrations) IS DISTINCT FROM '20261220_51' THEN
  RAISE EXCEPTION 'Migration 52 requires migration 51';
 END IF;
END $$;

-- The timestamp of a ledger entry is not evidence of the external payment date.
-- Old receipts retain NULL for both fields. billing_report already serializes these rows.
ALTER TABLE csat_internal.tutor_payouts
 ADD COLUMN paid_on date,
 ADD COLUMN note text CHECK (length(note)<=160);
DROP FUNCTION public.record_tutor_payout(uuid,uuid,numeric,numeric,text,uuid);
CREATE FUNCTION public.record_tutor_payout(p_period_id uuid,p_tutor_id uuid,p_amount numeric,p_expected_balance numeric,p_reference text,p_request_id uuid,
 p_paid_on date DEFAULT NULL,p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE payload jsonb; prior jsonb; period_label text; remaining numeric; pid uuid;
BEGIN
 PERFORM csat_internal.require_admin();
 payload:=jsonb_build_object('period',p_period_id,'tutor',p_tutor_id,'amount',p_amount,'balance',p_expected_balance,'reference',p_reference);
 -- Preserve request identity for old clients, including retries after this migration.
 IF p_paid_on IS NOT NULL OR p_note IS NOT NULL THEN
   IF p_paid_on IS NULL OR NOT isfinite(p_paid_on) OR p_paid_on<date '0001-01-01'
      OR p_paid_on>(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date OR length(trim(coalesce(p_note,'')))>160 THEN
     RAISE EXCEPTION 'Ngày thực chi hoặc ghi chú không hợp lệ.' USING ERRCODE='22023';
   END IF;
   payload:=payload||jsonb_build_object('paid_on',p_paid_on,'note',nullif(trim(p_note),''));
 END IF;
 prior:=csat_internal.start_operation('tutor_payout',p_request_id,payload);
 IF prior IS NOT NULL THEN RETURN prior; END IF;
 IF p_amount IS NULL OR p_amount<=0 OR p_amount>=1000000000000 OR p_amount<>round(p_amount,2)
    OR length(trim(coalesce(p_reference,''))) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Số tiền hoặc mã giao dịch không hợp lệ.' USING ERRCODE='22023'; END IF;
 SELECT label INTO period_label FROM public.billing_periods WHERE period_id=p_period_id AND source='ledger' AND closed_at IS NOT NULL;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.billing_sessions WHERE period_id=p_period_id AND tutor_id=p_tutor_id) THEN
    RAISE EXCEPTION 'Không có lương đã chốt cho gia sư trong kỳ này.' USING ERRCODE='22023'; END IF;
 remaining:=(csat_internal.billing_snapshot(NULL,NULL,period_label,p_tutor_id)->>'totalTutorSalary')::numeric -
   coalesce((SELECT sum(amount) FROM csat_internal.tutor_payouts WHERE period_id=p_period_id AND tutor_id=p_tutor_id),0);
 IF remaining IS DISTINCT FROM p_expected_balance THEN
    RAISE EXCEPTION 'Số dư đã thay đổi. Hãy tải lại bảng lương.' USING ERRCODE='40001'; END IF;
 IF p_amount>remaining THEN RAISE EXCEPTION 'Số tiền vượt khoản còn phải trả.' USING ERRCODE='23514'; END IF;
 IF EXISTS(SELECT FROM csat_internal.tutor_payouts WHERE period_id=p_period_id AND tutor_id=p_tutor_id AND reference=trim(p_reference)) THEN
    RAISE EXCEPTION 'Đã ghi nhận mã giao dịch này trong kỳ.' USING ERRCODE='23505'; END IF;
 INSERT INTO csat_internal.tutor_payouts(period_id,tutor_id,actor_id,amount,reference,paid_on,note)
 VALUES(p_period_id,p_tutor_id,auth.uid(),p_amount,trim(p_reference),p_paid_on,nullif(trim(p_note),'')) RETURNING payout_id INTO pid;
 RETURN csat_internal.finish_operation('tutor_payout',p_request_id,payload,jsonb_build_object('payout_id',pid,'balance',remaining-p_amount));
END $$;
REVOKE ALL ON FUNCTION public.record_tutor_payout(uuid,uuid,numeric,numeric,text,uuid,date,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.record_tutor_payout(uuid,uuid,numeric,numeric,text,uuid,date,text) TO authenticated;

INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_52');
NOTIFY pgrst,'reload schema';
COMMIT;
