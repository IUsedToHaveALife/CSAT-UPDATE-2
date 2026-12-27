BEGIN;
SET LOCAL lock_timeout='5s';

-- Both listing and the locked receipt writer from 38 check the current assignment.
-- Verify every original or adjusted line, including invoices created by an adjustment.
CREATE OR REPLACE FUNCTION csat_internal.tutor_can_collect(pid uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
   SELECT FROM public.payments p
   JOIN public.classes c USING(class_id)
   JOIN public.class_students cs USING(class_id,student_id)
   JOIN public.students s USING(student_id)
   WHERE p.payment_id=pid AND c.status='active' AND cs.status='active' AND s.status='Đang học'
     AND public.is_current_class_tutor(p.class_id)
     AND (SELECT bool_and(b.class_id=p.class_id AND i.student_id=p.student_id
                         AND bp.label=p.billing_period AND bp.source='ledger')
          FROM (SELECT item_id FROM public.billing_items WHERE payment_id=pid
                UNION ALL SELECT item_id FROM public.billing_adjustments WHERE payment_id=pid) lines
          JOIN public.billing_items i USING(item_id)
          JOIN public.billing_sessions b USING(session_id)
          JOIN public.billing_periods bp USING(period_id))
 );
$$;

CREATE OR REPLACE FUNCTION public.tutor_payment_accounts() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF public.current_tutor_id() IS NULL THEN
   RAISE EXCEPTION 'Tài khoản gia sư không hợp lệ.' USING ERRCODE='42501';
 END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object(
   'payment_id',p.payment_id,'student_name',s.name,'class_name',c.name,'class_id',c.class_id,
   'period',p.billing_period,'due',d.due_on,
   'amount',p.amount+coalesce((SELECT sum(a.tuition_delta) FROM public.billing_adjustments a WHERE a.payment_id=p.payment_id),0),
   'balance',csat_internal.payment_balance(p.payment_id))
   ORDER BY bp.end_date DESC,c.name,s.name,p.payment_id),'[]')
   FROM public.payments p JOIN public.classes c USING(class_id) JOIN public.students s USING(student_id)
   JOIN public.billing_periods bp ON bp.label=p.billing_period
   LEFT JOIN csat_internal.tuition_deadlines d USING(period_id)
   WHERE csat_internal.tutor_can_collect(p.payment_id));
END $$;

-- Period labels are free text. Open the latest teaching period first.
DO $$
DECLARE d text:=pg_get_functiondef('public.tutor_billing_history(text)'::regprocedure);
BEGIN
 d:=replace(d,'ORDER BY label DESC','ORDER BY last_date DESC,label DESC');
 d:=replace(d,'SELECT DISTINCT billing_period AS label','SELECT billing_period AS label,max(date) AS last_date');
 d:=replace(d,'AND billing_period IS NOT NULL','AND billing_period IS NOT NULL GROUP BY billing_period');
 IF strpos(d,'ORDER BY last_date DESC')=0 OR strpos(d,'GROUP BY billing_period')=0 THEN
   RAISE EXCEPTION 'Unexpected salary period query';
 END IF;
 EXECUTE d;
END $$;

REVOKE ALL ON FUNCTION public.tutor_payment_accounts(),public.tutor_record_receipt(uuid,uuid,numeric) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tutor_payment_accounts(),public.tutor_record_receipt(uuid,uuid,numeric) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES ('20270119_93');
NOTIFY pgrst,'reload schema';
COMMIT;
