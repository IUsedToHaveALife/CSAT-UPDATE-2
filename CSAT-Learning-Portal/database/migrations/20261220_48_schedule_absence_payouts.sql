BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261130_45') THEN RAISE EXCEPTION 'Apply 45 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261220_48') THEN RAISE EXCEPTION 'Migration 48 already applied'; END IF;
END $$;

-- Only sessions created under the new policy, on or after the creation day in Vietnam.
-- Old sessions retain NULL even if attendance is recorded or the class is rescheduled later.
ALTER TABLE public.sessions ADD COLUMN absence_policy_from date,
 ADD COLUMN planned_content text CHECK(length(planned_content)<=2000),
 ADD COLUMN cancellation_reason text CHECK(length(cancellation_reason) BETWEEN 1 AND 500),
 ADD COLUMN cancelled_at timestamptz, ADD COLUMN cancelled_by uuid;
ALTER TABLE public.sessions ALTER COLUMN absence_policy_from SET DEFAULT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
-- BEFORE UPDATE history guards compare full OLD/NEW rows during account removal.
-- A generated column would be NULL in NEW at that point, rejecting legitimate removals.
ALTER TABLE public.sessions ADD COLUMN charge_unexcused boolean NOT NULL DEFAULT false;
CREATE FUNCTION csat_internal.set_absence_policy() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 NEW.charge_unexcused:=coalesce(NEW.date>=NEW.absence_policy_from,false);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.set_absence_policy() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER set_absence_policy BEFORE INSERT OR UPDATE OF date,absence_policy_from,charge_unexcused ON public.sessions
 FOR EACH ROW EXECUTE FUNCTION csat_internal.set_absence_policy();

CREATE FUNCTION csat_internal.capture_cancellation() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.status='cancelled' AND OLD.status IS DISTINCT FROM NEW.status THEN
  NEW.cancelled_by:=auth.uid();
  NEW.cancelled_at:=clock_timestamp();
  NEW.cancellation_reason:=coalesce(NEW.cancellation_reason,'Hủy theo thay đổi phân công hoặc trạng thái lớp');
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.capture_cancellation() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER capture_cancellation BEFORE UPDATE OF status ON public.sessions FOR EACH ROW EXECUTE FUNCTION csat_internal.capture_cancellation();

-- Preserve the existing class lock, authorization, idempotency and accounting guards.
-- Reject unexpected versions instead of silently applying only part of the change.
CREATE FUNCTION csat_internal.patch48(src text,anchor text,replacement text) RETURNS text
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF strpos(src,anchor)=0 THEN RAISE EXCEPTION 'Unexpected definition in migration 48, missing %',anchor; END IF;
 RETURN replace(src,anchor,replacement);
END $$;
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('csat_internal.manage_class_core(text,uuid,jsonb,uuid)'::regprocedure);
 d:=csat_internal.patch48(d,$a$WHEN 'edit_session' THEN$a$,$b$WHEN 'edit_sessions' THEN
   PERFORM csat_internal.require_admin();
   IF jsonb_typeof(p_data->'session_ids') IS DISTINCT FROM 'array'
      OR jsonb_array_length(p_data->'session_ids')=0
      OR (SELECT count(DISTINCT v::uuid) FROM jsonb_array_elements_text(p_data->'session_ids') v)<>jsonb_array_length(p_data->'session_ids')
      OR NOT (p_data ? 'planned_content' OR p_data ? 'start_time')
      OR (p_data ? 'start_time')<>(p_data ? 'end_time')
      OR (p_data ? 'planned_content' AND (jsonb_typeof(p_data->'planned_content')<>'string' OR length(trim(p_data->>'planned_content')) NOT BETWEEN 1 AND 2000))
      OR (p_data ? 'start_time' AND (coalesce(p_data->>'start_time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                                OR coalesce(p_data->>'end_time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')) THEN
      RAISE EXCEPTION 'Chọn các buổi khác nhau và nhập giờ hoặc nội dung hợp lệ.' USING ERRCODE='22023';
   END IF;
   FOR sid IN SELECT v::uuid FROM jsonb_array_elements_text(p_data->'session_ids') v ORDER BY 1 LOOP
     SELECT * INTO s FROM public.sessions WHERE session_id=sid AND class_id=cid FOR UPDATE;
     IF NOT FOUND OR s.billing_period IS NOT NULL OR s.status IS DISTINCT FROM 'scheduled'
        OR EXISTS(SELECT FROM public.session_attendance WHERE session_id=sid) THEN
       RAISE EXCEPTION 'Chỉ sửa được buổi thuộc lớp, chưa học và chưa chốt.' USING ERRCODE='23514';
     END IF;
     IF p_data ? 'start_time' THEN
       PERFORM csat_internal.check_session_slot(cid,s.tutor_id_snapshot,s.date,(p_data->>'start_time')::time,(p_data->>'end_time')::time,sid);
     END IF;
     UPDATE public.sessions SET start_time=coalesce((p_data->>'start_time')::time,s.start_time),
       end_time=coalesce((p_data->>'end_time')::time,s.end_time),planned_content=coalesce(trim(p_data->>'planned_content'),s.planned_content)
       WHERE session_id=sid;
     n:=n+1;
   END LOOP;
 WHEN 'edit_session' THEN$b$);
 d:=csat_internal.patch48(d,$a$UPDATE public.sessions SET status='cancelled' WHERE session_id=sid;$a$,$b$
     IF s.status IS DISTINCT FROM 'scheduled' THEN RAISE EXCEPTION 'Buổi đã hủy.' USING ERRCODE='23514'; END IF;
     IF p_data ? 'reason' AND (jsonb_typeof(p_data->'reason')<>'string' OR length(trim(p_data->>'reason')) NOT BETWEEN 1 AND 500) THEN
       RAISE EXCEPTION 'Lý do hủy không hợp lệ.' USING ERRCODE='22023';
     END IF;
     UPDATE public.sessions SET status='cancelled',cancellation_reason=coalesce(trim(p_data->>'reason'),'Chưa ghi lý do') WHERE session_id=sid;$b$);
 EXECUTE d;
END $$;

ALTER TABLE public.session_attendance ADD COLUMN absence_reason text
 CHECK(absence_reason IS NULL OR (status='absent' AND absence_reason IN ('excused','unexcused','unknown')));
ALTER TABLE public.billing_items ADD COLUMN absence_reason text,
 ADD COLUMN charge_unexcused boolean NOT NULL DEFAULT false;
ALTER TABLE public.billing_adjustments ADD COLUMN corrected_absence_reason text
 CHECK(corrected_absence_reason IS NULL OR (corrected_status='absent' AND corrected_absence_reason IN ('excused','unexcused','unknown')));

CREATE FUNCTION csat_internal.billable(st public.attendance_status,reason text,charge boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(st='attended' OR (st='absent' AND reason='unexcused' AND charge),false)
$$;
REVOKE ALL ON FUNCTION csat_internal.billable(public.attendance_status,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.billing_items DROP CONSTRAINT billing_items_check,
 ADD CONSTRAINT billing_items_amount_by_policy CHECK(amount=CASE WHEN csat_internal.billable(status,absence_reason,charge_unexcused) THEN fee ELSE 0 END);

DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.take_attendance_safe(uuid,jsonb)'::regprocedure);
 d:=csat_internal.patch48(d,$a$INSERT INTO public.session_attendance(session_id,student_id,status,tuition_fee_snapshot,notes)$a$,$b$
   IF x ? 'absence_reason' AND (x->>'status'<>'absent' OR coalesce(x->>'absence_reason','') NOT IN ('excused','unexcused','unknown')) THEN
     RAISE EXCEPTION 'Lý do vắng không hợp lệ.' USING ERRCODE='22023';
   END IF;
   INSERT INTO public.session_attendance(session_id,student_id,status,tuition_fee_snapshot,notes,absence_reason)$b$);
 d:=csat_internal.patch48(d,$a$fee,x->>'notes')$a$,$b$fee,x->>'notes',CASE WHEN x->>'status'='absent' THEN coalesce(x->>'absence_reason','unknown') END)$b$);
 d:=csat_internal.patch48(d,'notes=EXCLUDED.notes;', $b$notes=EXCLUDED.notes,
     absence_reason=CASE WHEN EXCLUDED.status='absent' AND NOT x ? 'absence_reason'
       THEN coalesce(session_attendance.absence_reason,'unknown') ELSE EXCLUDED.absence_reason END;$b$);
 EXECUTE d;
END $$;

CREATE OR REPLACE VIEW csat_internal.effective_attendance AS
 SELECT a.attendance_id,a.session_id,a.student_id,coalesce(x.corrected_status,a.status) AS status,
 coalesce(x.corrected_fee,a.tuition_fee_snapshot) AS tuition_fee_snapshot,a.notes,a.status AS original_status,x.adjustment_id,
 CASE WHEN coalesce(x.corrected_status,a.status)='absent' THEN
   coalesce(CASE WHEN x.adjustment_id IS NOT NULL THEN x.corrected_absence_reason ELSE a.absence_reason END,'unknown') END AS absence_reason
 FROM public.session_attendance a LEFT JOIN public.billing_items i USING(attendance_id)
 LEFT JOIN LATERAL(SELECT b.corrected_status,b.corrected_fee,b.adjustment_id,b.corrected_absence_reason FROM public.billing_adjustments b
 WHERE b.item_id=i.item_id ORDER BY b.created_at DESC,b.adjustment_id DESC LIMIT 1) x ON true;

DO $$ DECLARE d text; bill text:='csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused)'; BEGIN
 d:=pg_get_functiondef('public.parent_learning_portal(text,uuid,text,integer)'::regprocedure);
 d:=csat_internal.patch48(d,$a$'tuition_amount',CASE WHEN s.status='cancelled' THEN NULL WHEN a.status='absent' THEN 0 WHEN a.status='attended' THEN a.tuition_fee_snapshot ELSE NULL END$a$,
 $b$'absence_reason',a.absence_reason,'tuition_amount',CASE WHEN s.status='cancelled' THEN NULL WHEN a.status='attended' THEN a.tuition_fee_snapshot WHEN a.status='absent' THEN 0 END$b$);
 EXECUTE csat_internal.patch48(d,$a$a.status='attended'$a$,bill);
 d:=pg_get_functiondef('public.tutor_month_summary(date,date)'::regprocedure);
 EXECUTE csat_internal.patch48(d,$a$session_id=s.session_id AND status='attended'$a$,
 'session_id=s.session_id AND csat_internal.billable(status,absence_reason,s.charge_unexcused)');

 -- Effective status, classification and amounts are used by preview, salary, close and history.
 d:=pg_get_functiondef('csat_internal.billing_snapshot(date,date,text,uuid)'::regprocedure);
 d:=csat_internal.patch48(d,'ba.corrected_status,ba.corrected_fee','ba.corrected_status,ba.corrected_fee,ba.corrected_absence_reason');
 d:=csat_internal.patch48(d,'GROUP BY s.session_id',$b$
  CROSS JOIN LATERAL (SELECT CASE WHEN coalesce(adj.corrected_status,bi.status,a.status)='absent'
    THEN coalesce(CASE WHEN adj.corrected_status IS NOT NULL THEN adj.corrected_absence_reason ELSE a.absence_reason END,'unknown') END AS absence_reason) r
  GROUP BY s.session_id$b$);
 d:=csat_internal.patch48(d,$a$coalesce(adj.corrected_status,bi.status,a.status)='attended'$a$,
   'csat_internal.billable(coalesce(adj.corrected_status,bi.status,a.status),r.absence_reason,s.charge_unexcused)');
 d:=csat_internal.patch48(d,$a$'original_amount',coalesce(bi.amount,CASE WHEN a.status='attended'$a$,
   $b$'absence_reason',r.absence_reason,'charge_unexcused',s.charge_unexcused,
    'billable',csat_internal.billable(coalesce(adj.corrected_status,bi.status,a.status),r.absence_reason,s.charge_unexcused),
    'original_amount',coalesce(bi.amount,CASE WHEN csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused)$b$);
 EXECUTE d;
 d:=pg_get_functiondef('public.close_billing_period(date,date,text,text,uuid,uuid[])'::regprocedure);
 d:=csat_internal.patch48(d,$a$a.status='attended' AND a.tuition_fee_snapshot=0$a$,
   'csat_internal.billable(a.status,a.absence_reason,r.charge_unexcused) AND a.tuition_fee_snapshot=0');
 d:=csat_internal.patch48(d,$a$WHERE s.period_id=period_id_new AND a.status='attended'$a$,
   'JOIN public.sessions se ON se.session_id=a.session_id WHERE s.period_id=period_id_new AND csat_internal.billable(a.status,a.absence_reason,se.charge_unexcused)');
 d:=csat_internal.patch48(d,'amount,zero_fee_confirmed)','amount,zero_fee_confirmed,absence_reason,charge_unexcused)');
 d:=csat_internal.patch48(d,$a$CASE WHEN a.status='attended' THEN$a$,
   'CASE WHEN csat_internal.billable(a.status,a.absence_reason,se.charge_unexcused) THEN');
 d:=csat_internal.patch48(d,$a$ELSE 0 END,a.attendance_id=ANY(coalesce(p_zero_fee_attendance_ids,'{}'))$a$,
   $b$ELSE 0 END,a.attendance_id=ANY(coalesce(p_zero_fee_attendance_ids,'{}')),a.absence_reason,se.charge_unexcused$b$);
 EXECUTE csat_internal.patch48(d,'JOIN public.students st USING(student_id)','JOIN public.students st USING(student_id) JOIN public.sessions se ON se.session_id=a.session_id');
END $$;


-- Keep the original call shape through trailing default arguments. Corrections and
-- reversals capture the effective absence reason separately from the admin's note.
DROP FUNCTION public.apply_billing_adjustment(uuid,public.attendance_status,numeric,text,text,uuid,uuid);
DROP FUNCTION public.preview_billing_adjustment(uuid,public.attendance_status,numeric,uuid);
CREATE FUNCTION public.preview_billing_adjustment(p_item_id uuid,p_status public.attendance_status,p_fee numeric,p_reverse_id uuid DEFAULT NULL,p_absence_reason text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE item public.billing_items%ROWTYPE; bs public.billing_sessions%ROWTYPE; last_adj public.billing_adjustments%ROWTYPE;
  original public.billing_adjustments%ROWTYPE; current_reason text; current_fee numeric; current_status public.attendance_status;
  tuition_before numeric; tuition_after numeric; delta numeric; csat_delta numeric;
BEGIN
  PERFORM csat_internal.require_admin();
  SELECT * INTO item FROM public.billing_items WHERE item_id=p_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kỳ cũ hoặc chi tiết không tồn tại; cần đối soát riêng.' USING ERRCODE='22023'; END IF;
  SELECT * INTO bs FROM public.billing_sessions WHERE session_id=item.session_id;
  SELECT * INTO last_adj FROM public.billing_adjustments WHERE item_id=p_item_id ORDER BY created_at DESC,adjustment_id DESC LIMIT 1;
  current_fee:=coalesce(last_adj.corrected_fee,item.fee); current_status:=coalesce(last_adj.corrected_status,item.status);
  IF current_status='absent' THEN
    current_reason:=coalesce(CASE WHEN last_adj.adjustment_id IS NULL THEN item.absence_reason ELSE last_adj.corrected_absence_reason END,'unknown');
  END IF;
  IF p_reverse_id IS NOT NULL THEN
    SELECT * INTO original FROM public.billing_adjustments WHERE adjustment_id=p_reverse_id AND item_id=p_item_id;
    IF NOT FOUND OR original.reversal_of IS NOT NULL OR last_adj.adjustment_id IS DISTINCT FROM p_reverse_id THEN
      RAISE EXCEPTION 'Chỉ đảo khoản điều chỉnh mới nhất của dòng này; các trường hợp khác cần lập đính chính mới.' USING ERRCODE='22023';
    END IF;
    SELECT coalesce(a.corrected_fee,item.fee),coalesce(a.corrected_status,item.status) ,CASE WHEN coalesce(a.corrected_status,item.status)='absent' THEN
      coalesce(CASE WHEN a.adjustment_id IS NULL THEN item.absence_reason ELSE a.corrected_absence_reason END,'unknown') END
      INTO p_fee,p_status,p_absence_reason
      FROM (SELECT 1) seed LEFT JOIN LATERAL(SELECT * FROM public.billing_adjustments WHERE item_id=p_item_id AND adjustment_id<>p_reverse_id
        ORDER BY created_at DESC,adjustment_id DESC LIMIT 1) a ON true;
  END IF;
  IF p_absence_reason IS NOT NULL AND (p_status<>'absent' OR p_absence_reason NOT IN ('excused','unexcused','unknown')) THEN
    RAISE EXCEPTION 'Lý do vắng không hợp lệ.' USING ERRCODE='22023';
  END IF;
  IF p_status='absent' THEN p_absence_reason:=coalesce(p_absence_reason,current_reason,'unknown'); END IF;
  IF p_status IS NULL OR p_fee IS NULL OR p_fee::text IN ('NaN','Infinity','-Infinity') OR p_fee>=1000000000000 OR p_fee<0 OR p_fee<>round(p_fee,2) THEN RAISE EXCEPTION 'Điểm danh hoặc đơn giá điều chỉnh không hợp lệ.' USING ERRCODE='22023'; END IF;
  IF p_status=current_status AND p_fee=current_fee AND p_absence_reason IS NOT DISTINCT FROM current_reason THEN RAISE EXCEPTION 'Nội dung điều chỉnh không thay đổi.' USING ERRCODE='22023'; END IF;
  tuition_before:=bs.tuition+coalesce((SELECT sum(a.tuition_delta) FROM public.billing_adjustments a JOIN public.billing_items i USING(item_id) WHERE i.session_id=bs.session_id),0);
  delta:=(CASE WHEN csat_internal.billable(p_status,p_absence_reason,item.charge_unexcused) THEN p_fee ELSE 0 END)-(CASE WHEN csat_internal.billable(current_status,current_reason,item.charge_unexcused) THEN current_fee ELSE 0 END);
  tuition_after:=tuition_before+delta;
  csat_delta:=(CASE WHEN tuition_after>0 THEN bs.csat_rate ELSE 0 END)-(CASE WHEN tuition_before>0 THEN bs.csat_rate ELSE 0 END);
  RETURN jsonb_build_object('item_id',p_item_id,'session_id',bs.session_id,'absence_reason',p_absence_reason,'status',p_status,'fee',p_fee,
    'tuition_delta',delta,'csat_delta',csat_delta,'net_delta',delta-csat_delta,'tuition_before',tuition_before,'tuition_after',tuition_after,
    'previewToken',md5(jsonb_build_array(p_item_id,current_status,current_fee,last_adj.adjustment_id,tuition_before,p_status,p_fee,p_reverse_id,p_absence_reason)::text));
END $$;

CREATE FUNCTION public.apply_billing_adjustment(p_item_id uuid,p_status public.attendance_status,p_fee numeric,p_reason text,
  p_preview_token text,p_request_id uuid,p_reverse_id uuid DEFAULT NULL,p_absence_reason text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE payload jsonb; prior jsonb; preview jsonb; item public.billing_items%ROWTYPE; bs public.billing_sessions%ROWTYPE;
  pid uuid; label_text text; aid uuid;
BEGIN
  PERFORM csat_internal.require_admin();
  payload:=jsonb_build_object('item',p_item_id,'status',p_status,'fee',p_fee,'reason',p_reason,'preview',p_preview_token,'reverse',p_reverse_id,'absence_reason',p_absence_reason);
  prior:=csat_internal.start_operation('adjustment',p_request_id,payload); IF prior IS NOT NULL THEN RETURN prior; END IF;
  preview:=public.preview_billing_adjustment(p_item_id,p_status,p_fee,p_reverse_id,p_absence_reason);
  IF preview->>'previewToken' IS DISTINCT FROM p_preview_token THEN RAISE EXCEPTION 'Dữ liệu đã thay đổi. Hãy xem trước lại.' USING ERRCODE='40001'; END IF;
  IF length(trim(coalesce(p_reason,'')))=0 THEN RAISE EXCEPTION 'Cần ghi rõ lý do điều chỉnh.' USING ERRCODE='22023'; END IF;
  SELECT * INTO item FROM public.billing_items WHERE item_id=p_item_id;
  SELECT * INTO bs FROM public.billing_sessions WHERE session_id=item.session_id;
  SELECT label INTO label_text FROM public.billing_periods WHERE period_id=bs.period_id;
  SELECT payment_id INTO pid FROM public.payments WHERE class_id=bs.class_id AND student_id=item.student_id AND billing_period=label_text;
  IF pid IS NULL THEN
    -- A previously absent/free student may first acquire a debt through an adjustment.
    INSERT INTO public.payments(student_id,class_id,billing_period,amount,status) VALUES(item.student_id,bs.class_id,label_text,0,'unpaid') RETURNING payment_id INTO pid;
  END IF;
  INSERT INTO public.billing_adjustments(item_id,payment_id,corrected_status,corrected_fee,tuition_delta,csat_delta,net_delta,reason,actor_id,reversal_of,corrected_absence_reason)
  VALUES(p_item_id,pid,(preview->>'status')::public.attendance_status,(preview->>'fee')::numeric,
    (preview->>'tuition_delta')::numeric,(preview->>'csat_delta')::numeric,(preview->>'net_delta')::numeric,p_reason,auth.uid(),p_reverse_id,preview->>'absence_reason')
    RETURNING adjustment_id INTO aid;
  UPDATE public.payments SET status=CASE WHEN csat_internal.payment_balance(pid)<=0 THEN 'paid'::public.payment_status ELSE 'unpaid'::public.payment_status END WHERE payment_id=pid;
  RETURN csat_internal.finish_operation('adjustment',p_request_id,payload,preview||jsonb_build_object('message','Đã ghi nhận khoản điều chỉnh.','adjustment_id',aid,'payment_id',pid,'balance',csat_internal.payment_balance(pid)));
END $$;

REVOKE ALL ON FUNCTION public.preview_billing_adjustment(uuid,public.attendance_status,numeric,uuid,text),
 public.apply_billing_adjustment(uuid,public.attendance_status,numeric,text,text,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.preview_billing_adjustment(uuid,public.attendance_status,numeric,uuid,text),
 public.apply_billing_adjustment(uuid,public.attendance_status,numeric,text,text,uuid,uuid,text) TO authenticated;

-- Append-only receipts for external payouts. No money is transferred by the Portal.
CREATE TABLE csat_internal.tutor_payouts (
 payout_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 period_id uuid NOT NULL REFERENCES public.billing_periods ON DELETE RESTRICT,
 tutor_id uuid NOT NULL, actor_id uuid NOT NULL,
 amount numeric(14,2) NOT NULL CHECK(amount>0 AND amount::text<>'NaN'),
 reference text NOT NULL CHECK(length(trim(reference)) BETWEEN 1 AND 200),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(period_id,tutor_id,reference)
);
REVOKE ALL ON csat_internal.tutor_payouts FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE ON csat_internal.tutor_payouts
 FOR EACH ROW EXECUTE FUNCTION csat_internal.immutable_record();
CREATE FUNCTION public.record_tutor_payout(p_period_id uuid,p_tutor_id uuid,p_amount numeric,p_expected_balance numeric,p_reference text,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE payload jsonb; prior jsonb; period_label text; remaining numeric; pid uuid;
BEGIN
 PERFORM csat_internal.require_admin();
 payload:=jsonb_build_object('period',p_period_id,'tutor',p_tutor_id,'amount',p_amount,'balance',p_expected_balance,'reference',p_reference);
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
 INSERT INTO csat_internal.tutor_payouts(period_id,tutor_id,actor_id,amount,reference)
 VALUES(p_period_id,p_tutor_id,auth.uid(),p_amount,trim(p_reference)) RETURNING payout_id INTO pid;
 RETURN csat_internal.finish_operation('tutor_payout',p_request_id,payload,jsonb_build_object('payout_id',pid,'balance',remaining-p_amount));
END $$;
REVOKE ALL ON FUNCTION public.record_tutor_payout(uuid,uuid,numeric,numeric,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.record_tutor_payout(uuid,uuid,numeric,numeric,text,uuid) TO authenticated;
DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.billing_report(date,date,text)'::regprocedure);
 EXECUTE csat_internal.patch48(d,$a$'period',period_data,'payments',payments_data$a$,
 $b$'period',period_data,'payments',payments_data,'payouts',
    coalesce((SELECT jsonb_agg((to_jsonb(t)-'actor_id')||jsonb_build_object('tutor_id',u.tutor_id) ORDER BY t.recorded_at DESC)
      FROM csat_internal.tutor_payouts t LEFT JOIN public.tutors u ON u.tutor_id=t.tutor_id
      WHERE t.period_id=(period_data->>'period_id')::uuid),'[]'::jsonb)$b$);
END $$;
DROP FUNCTION csat_internal.patch48(text,text,text);
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_48');
NOTIFY pgrst,'reload schema';
COMMIT;
