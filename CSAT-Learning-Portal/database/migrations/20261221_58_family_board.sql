BEGIN;
SET LOCAL lock_timeout='5s';

-- Store only opaque event keys, scoped to the signed-in guardian.
CREATE TABLE csat_internal.family_read (
  parent_id uuid REFERENCES public.parent_accounts(parent_id) ON DELETE CASCADE,
  actor uuid NOT NULL, event_key text NOT NULL CHECK(event_key ~ '^[0-9a-f]{64}$'),
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(parent_id, actor, event_key)
);
REVOKE ALL ON csat_internal.family_read FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.parent_mark_read(p_keys text[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a jsonb:=public.parent_access(); pid uuid:=(a->>'parent_id')::uuid;
BEGIN
 IF a->>'state' IS DISTINCT FROM 'active' OR pid IS NULL THEN
  RAISE EXCEPTION 'Không có quyền.' USING ERRCODE='42501';
 END IF;
 IF p_keys IS NULL OR cardinality(p_keys) NOT BETWEEN 1 AND 500 THEN
  RAISE EXCEPTION 'Kiểm tra thông báo.' USING ERRCODE='22023';
 END IF;
 DELETE FROM csat_internal.family_read WHERE parent_id=pid AND actor=auth.uid() AND seen_at<now()-interval '65 days';
 INSERT INTO csat_internal.family_read(parent_id,actor,event_key)
 SELECT pid,auth.uid(),k FROM unnest(p_keys) k ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.parent_family_board(p_month text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 base jsonb:=public.parent_family();
 pid uuid:=(public.parent_access()->>'parent_id')::uuid;
 today date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
 start_day date;
 child jsonb; sid uuid; report jsonb; students jsonb:='[]'; lessons jsonb; notices jsonb;
BEGIN
 IF p_month IS NOT NULL AND p_month !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN
  RAISE EXCEPTION 'Tháng không hợp lệ.' USING ERRCODE='22023';
 END IF;
 start_day:=(coalesce(p_month,base->>'month')||'-01')::date;
 FOR child IN SELECT value FROM jsonb_array_elements(base->'children') LOOP
  sid:=(child->>'student_id')::uuid;
  -- Use exactly the child's public balances, including corrections and refunds.
  report:=public.parent_portal(sid,NULL,0);
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',s.session_id,'date',s.date,'start',s.start_time,'end',s.end_time,'name',c.name,
    'state',CASE WHEN s.status='completed' THEN coalesce(a.status::text,'completed') ELSE 'scheduled' END
  ) ORDER BY s.date,s.start_time,s.session_id),'[]') INTO lessons
  FROM public.sessions s JOIN public.classes c USING(class_id)
  LEFT JOIN csat_internal.effective_attendance a ON a.session_id=s.session_id AND a.student_id=sid
  WHERE s.date>=start_day AND s.date<start_day+interval '1 month'
    AND (s.status='completed' OR (s.status='scheduled' AND c.status='active' AND EXISTS(
      SELECT FROM public.class_students cs WHERE cs.class_id=c.class_id AND cs.student_id=sid AND cs.status='active')))
    AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=sid);
  SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.at DESC),'[]') INTO notices FROM (
   SELECT 'review' AS kind,r.review_id AS id,r.updated_at AS at,c.name,r.month_year AS period,
     (row_number() OVER (ORDER BY r.month_year DESC,r.updated_at DESC,r.review_id)-1) AS position
   FROM public.student_reviews r JOIN public.classes c USING(class_id)
   WHERE r.student_id=sid AND r.review_status='published'
   UNION ALL
   SELECT 'absence',s.session_id,(s.date+s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',c.name,a.absence_reason,NULL
   FROM public.sessions s JOIN public.classes c USING(class_id)
   JOIN csat_internal.effective_attendance a ON a.session_id=s.session_id AND a.student_id=sid
   WHERE s.status='completed' AND a.status='absent' AND s.date BETWEEN today-29 AND today
    AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=sid)
  ) n WHERE n.at >= ((today-29)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AND n.at<=now();
  students:=students||jsonb_build_array(child||jsonb_build_object(
   'lessons',lessons,'events',notices,'invoices',report->'invoices','provisional',report->'provisional'));
 END LOOP;
 RETURN base||jsonb_build_object('children',students,'today',today,'calendar',to_char(start_day,'YYYY-MM'),
   'seen',coalesce((SELECT jsonb_agg(event_key) FROM csat_internal.family_read
      WHERE parent_id=pid AND actor=auth.uid() AND seen_at>=now()-interval '65 days'),'[]'));
END $$;
REVOKE ALL ON FUNCTION public.parent_family_board(text),public.parent_mark_read(text[]) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_family_board(text),public.parent_mark_read(text[]) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261221_58');
NOTIFY pgrst,'reload schema';
COMMIT;
