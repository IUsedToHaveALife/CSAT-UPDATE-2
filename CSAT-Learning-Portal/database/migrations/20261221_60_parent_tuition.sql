BEGIN;
CREATE TABLE csat_internal.tuition_deadlines(
 period_id uuid PRIMARY KEY REFERENCES public.billing_periods(period_id) ON DELETE CASCADE,
 due_on date NOT NULL
);
REVOKE ALL ON csat_internal.tuition_deadlines FROM PUBLIC,anon,authenticated,service_role;

-- Record the optional deadline in the same transaction as the existing ledger close.
CREATE FUNCTION public.close_billing_with_deadline(p_start_date date,p_end_date date,p_label text,
 p_preview_token text,p_request_id uuid,p_zero_fee_attendance_ids uuid[],p_due_on date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; pid uuid; previous date;
BEGIN
 PERFORM csat_internal.require_admin();
 result:=public.close_billing_period(p_start_date,p_end_date,p_label,p_preview_token,p_request_id,p_zero_fee_attendance_ids);
 pid:=(result->>'period_id')::uuid;
 IF pid IS NULL THEN RETURN result; END IF;
 SELECT due_on INTO previous FROM csat_internal.tuition_deadlines WHERE period_id=pid;
 IF previous IS DISTINCT FROM p_due_on AND previous IS NOT NULL THEN
   RAISE EXCEPTION 'Kỳ đã có hạn thanh toán khác.' USING ERRCODE='22023';
 END IF;
 IF previous IS NULL THEN
   IF p_due_on IS NULL OR NOT isfinite(p_due_on) OR p_due_on<greatest(p_end_date,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) THEN
     RAISE EXCEPTION 'Hạn đóng phải từ hôm nay và không trước ngày cuối kỳ.' USING ERRCODE='22023';
   END IF;
   INSERT INTO csat_internal.tuition_deadlines VALUES(pid,p_due_on);
 END IF;
 RETURN result||jsonb_build_object('due_on',p_due_on);
END $$;

CREATE FUNCTION public.parent_tuition(p_student uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
 IF csat_internal.family_access(p_student)->>'state' IS DISTINCT FROM 'active' THEN
   RAISE EXCEPTION 'Không có quyền xem học phí.' USING ERRCODE='42501';
 END IF;
 RETURN (WITH closed AS (
   SELECT b.class_id,b.period_id,min(b.class_name) AS name,
    jsonb_agg(jsonb_build_object('date',b.date,'time',b.start_time,'status',a.status,'absence',a.absence_reason,
      'fee',a.tuition_fee_snapshot,'amount',i.amount+coalesce(x.delta,0),'delta',x.delta,
      'billable',csat_internal.billable(a.status,a.absence_reason,i.charge_unexcused))
      ORDER BY b.date,b.start_time,b.session_id) AS lines
   FROM public.billing_items i JOIN public.billing_sessions b USING(session_id)
    JOIN csat_internal.effective_attendance a ON a.attendance_id=i.attendance_id AND a.student_id=i.student_id
    LEFT JOIN LATERAL (SELECT sum(d.tuition_delta) delta FROM public.billing_adjustments d WHERE d.item_id=i.item_id) x ON true
   WHERE i.student_id=p_student GROUP BY b.class_id,b.period_id
 ), accounts AS (
   SELECT p.payment_id,p.class_id,p.billing_period,p.amount,p.created_at FROM public.payments p WHERE p.student_id=p_student
 ), invoices AS (
   SELECT coalesce(p.payment_id::text,cl.period_id::text||':'||cl.class_id::text) AS payment_id,
    coalesce(cl.name,c.name) AS class_name,coalesce(p.billing_period,bp.label) AS period,
    to_char(bp.end_date,'YYYY-MM') AS month,dd.due_on AS due,
    coalesce(p.amount,0)+coalesce((SELECT sum(d.tuition_delta) FROM public.billing_adjustments d WHERE d.payment_id=p.payment_id),0) AS amount,
    CASE WHEN p.payment_id IS NULL THEN 0 ELSE csat_internal.payment_balance(p.payment_id) END AS balance,
    coalesce(cl.lines,'[]') AS lines,
    CASE WHEN bp.source='ledger' THEN greatest(bp.closed_at,p.created_at) END AS issued
   FROM accounts p FULL JOIN (SELECT closed.*,periods.label FROM closed JOIN public.billing_periods periods USING(period_id)) cl
     ON cl.class_id=p.class_id AND cl.label=p.billing_period
   LEFT JOIN public.classes c ON c.class_id=p.class_id
   LEFT JOIN public.billing_periods bp ON bp.label=coalesce(p.billing_period,cl.label)
   LEFT JOIN csat_internal.tuition_deadlines dd ON dd.period_id=bp.period_id
 ), pending AS (
   SELECT s.class_id,c.name AS class_name,to_char(s.date,'YYYY-MM') AS month,s.date,s.start_time AS time,
    a.status,a.absence_reason AS absence,a.tuition_fee_snapshot AS fee,
    csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused) AS billable,
    CASE WHEN a.status IS NULL THEN NULL WHEN csat_internal.billable(a.status,a.absence_reason,s.charge_unexcused)
      THEN a.tuition_fee_snapshot ELSE 0 END AS amount
   FROM public.sessions s JOIN public.classes c USING(class_id)
    LEFT JOIN csat_internal.effective_attendance a ON a.session_id=s.session_id AND a.student_id=p_student
   WHERE s.billing_period IS NULL AND s.status<>'cancelled' AND s.date+s.end_time<=now() AT TIME ZONE 'Asia/Ho_Chi_Minh'
    AND NOT EXISTS(SELECT FROM public.billing_sessions bs WHERE bs.session_id=s.session_id)
    AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)
 ), provisional AS (
   SELECT class_name,month,sum(amount) AS amount,count(*) FILTER(WHERE amount IS NULL) AS unknown,
    jsonb_agg(to_jsonb(t)-'class_id'-'class_name'-'month' ORDER BY date,time) AS lines
   FROM pending t GROUP BY class_id,class_name,month
 ), events AS (
   SELECT e.payment_id,e.event_id AS id,e.kind,e.amount,e.occurred_at AS at FROM public.payment_events e JOIN accounts USING(payment_id)
   UNION ALL SELECT d.payment_id,d.adjustment_id,'adjustment',d.tuition_delta,d.created_at FROM public.billing_adjustments d JOIN accounts USING(payment_id)
 )
 SELECT jsonb_build_object('today',today,
  'invoices',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY month DESC NULLS LAST,payment_id) FROM invoices i),'[]'),
  'provisional',coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY month DESC,class_name) FROM provisional t),'[]'),
  'events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY at DESC) FROM events e
   WHERE at>=(today-29)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AND at<=now()),'[]')));
END $$;
REVOKE ALL ON FUNCTION public.parent_tuition(uuid),public.close_billing_with_deadline(date,date,text,text,uuid,uuid[],date) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_tuition(uuid),public.close_billing_with_deadline(date,date,text,text,uuid,uuid[],date) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261221_60');
NOTIFY pgrst,'reload schema';
COMMIT;
