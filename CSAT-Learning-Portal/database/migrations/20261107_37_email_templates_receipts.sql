BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261107_36') THEN RAISE EXCEPTION 'Apply migration 36 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261107_37') THEN RAISE EXCEPTION 'Migration 37 already applied'; END IF;
END $$;

-- Templates arrive from the reviewed content file through server-only workers.
-- Freeze rendered payloads in the first lease transaction; never re-render retries.
CREATE FUNCTION csat_internal.email_escape(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT replace(replace(replace(replace(replace(coalesce(p_text,''),'&','&amp;'),'<','&lt;'),'>','&gt;'),'"','&quot;'),'''','&#39;')
$$;
CREATE FUNCTION csat_internal.email_interpolate(p_text text,p_vars jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
 -- One pass: user values containing {{tokens}} must never be expanded again.
 RETURN (SELECT coalesce(string_agg(CASE WHEN part ~ '^\{\{[a-z_]+\}\}$' THEN coalesce(p_vars->>substr(part,3,length(part)-4),'') ELSE part END,'' ORDER BY ord),'')
 FROM regexp_split_to_table(regexp_replace(coalesce(p_text,''),'(\{\{[a-z_]+\}\})',E'\001\\1\001','g'),E'\001') WITH ORDINALITY x(part,ord));
END $$;
CREATE FUNCTION csat_internal.render_portal_email(p_template jsonb,p_vars jsonb,p_url text DEFAULT '') RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE subject text; title text; greeting text; footer text; label text; paragraph text; body text; plain text; html text;
BEGIN
 IF p_template IS NULL OR jsonb_typeof(p_template)<>'object' OR NOT p_template ?& ARRAY['subject','title','greeting','paragraphs','actionLabel','footer']
 OR jsonb_typeof(p_template->'paragraphs') IS DISTINCT FROM 'array' OR octet_length(p_template::text)>20000
 OR EXISTS(SELECT FROM jsonb_each(p_template) WHERE key IN ('subject','title','greeting','actionLabel','footer') AND jsonb_typeof(value)<>'string') THEN
  RAISE EXCEPTION 'Invalid email template' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT FROM jsonb_array_elements(p_template->'paragraphs') x WHERE jsonb_typeof(x)<>'string') THEN RAISE EXCEPTION 'Invalid email paragraphs' USING ERRCODE='22023'; END IF;
 subject:=regexp_replace(csat_internal.email_interpolate(p_template->>'subject',p_vars),E'[\r\n]+',' ','g');
 IF length(subject) NOT BETWEEN 1 AND 250 OR subject ~ E'[\r\n]' THEN RAISE EXCEPTION 'Invalid email subject' USING ERRCODE='22023'; END IF;
 title:=csat_internal.email_interpolate(p_template->>'title',p_vars);
 greeting:=csat_internal.email_interpolate(p_template->>'greeting',p_vars);
 footer:=csat_internal.email_interpolate(p_template->>'footer',p_vars);
 label:=p_template->>'actionLabel';
 plain:=title||E'\n\n'||greeting; body:='<p style="margin:0 0 20px">'||csat_internal.email_escape(greeting)||'</p>';
 FOR paragraph IN SELECT jsonb_array_elements_text(p_template->'paragraphs') LOOP
  paragraph:=csat_internal.email_interpolate(paragraph,p_vars);
  plain:=plain||E'\n\n'||paragraph;
  body:=body||'<p style="margin:0 0 20px">'||replace(csat_internal.email_escape(paragraph),E'\n','<br>')||'</p>';
 END LOOP;
 IF label<>'' AND p_url<>'' THEN
  IF p_url !~ '^https://[^[:space:]<>"'']+$' THEN RAISE EXCEPTION 'Invalid email link' USING ERRCODE='22023'; END IF;
  plain:=plain||E'\n\n'||label||': '||p_url;
  body:=body||'<p style="margin:28px 0"><a href="'||csat_internal.email_escape(p_url)||'" style="display:inline-block;background:#0f42c0;color:#ffffff;padding:13px 20px;border-radius:6px;text-decoration:none;font-weight:bold">'||csat_internal.email_escape(label)||'</a></p>';
 END IF;
 plain:=plain||E'\n\n'||footer||E'\n\nCSAT Tutor · https://portal.csatoj.vn\nLiên hệ: csattutor@gmail.com';
html:='<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'||csat_internal.email_escape(subject)||'</title></head><body style="margin:0;background:#f3f6fb;color:#243047;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #dce4ef;border-radius:10px"><tr><td align="center" bgcolor="#ffffff" style="padding:24px;border-bottom:1px solid #e4eaf3;text-align:center;background:#ffffff"><img src="https://portal.csatoj.vn/images/csat-mark.png" alt="CSAT Tutor" width="280" height="141" style="display:block;width:280px;max-width:100%;height:auto;margin:0 auto;border:0"></td></tr><tr><td style="padding:28px 24px;word-break:break-word;overflow-wrap:anywhere"><h1 style="margin:0 0 24px;font-size:24px;line-height:1.35;color:#0f42c0">'||csat_internal.email_escape(title)||'</h1>'||body||'<p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #e4eaf3;color:#5c677b;font-size:13px">'||csat_internal.email_escape(footer)||'</p></td></tr><tr><td style="padding:20px 24px;background:#e3f2fd;font-size:13px;color:#46536b">CSAT Tutor · Lập trình thi đấu<br><a href="https://portal.csatoj.vn" style="color:#0f42c0">portal.csatoj.vn</a> · <a href="mailto:csattutor@gmail.com" style="color:#0f42c0">csattutor@gmail.com</a></td></tr></table></td></tr></table></body></html>';
 RETURN jsonb_build_object('subject',subject,'text',plain,'html',html);
END $$;
REVOKE ALL ON FUNCTION csat_internal.email_escape(text),csat_internal.email_interpolate(text,jsonb),csat_internal.render_portal_email(jsonb,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE public.consultation_email_outbox ADD COLUMN use_reviewed_template boolean NOT NULL DEFAULT false;
CREATE TABLE public.registration_receipt_outbox (
 request_id uuid PRIMARY KEY REFERENCES public.consultation_requests ON DELETE RESTRICT,
 payload jsonb NOT NULL DEFAULT '{}',
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','accepted','failed','manual_review')),
 attempts integer NOT NULL DEFAULT 0,first_attempt_at timestamptz,next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_id uuid,lease_until timestamptz,provider_id text,error_code text,accepted_at timestamptz
);
CREATE INDEX registration_receipt_pending ON public.registration_receipt_outbox(next_attempt_at) WHERE status IN ('queued','failed','sending');
ALTER TABLE public.registration_receipt_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_receipt_outbox FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.registration_receipt_outbox TO authenticated;
CREATE POLICY admin_read ON public.registration_receipt_outbox FOR SELECT TO authenticated USING(public.is_admin());
ALTER TABLE public.email_reconciliations ADD COLUMN receipt_id uuid REFERENCES public.registration_receipt_outbox ON DELETE RESTRICT;
-- Refuse a drifted constraint rather than removing unrelated protection.
DO $$ DECLARE constraint_name text; BEGIN
 SELECT conname INTO STRICT constraint_name FROM pg_constraint WHERE conrelid='public.email_reconciliations'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%num_nonnulls(review_outbox_id, consultation_id)%';
 EXECUTE format('ALTER TABLE public.email_reconciliations DROP CONSTRAINT %I',constraint_name);
END $$;
ALTER TABLE public.email_reconciliations ADD CONSTRAINT email_reconciliation_one_target CHECK(num_nonnulls(review_outbox_id,consultation_id,receipt_id)=1);

-- Extend the existing trigger, preserving its staff detail projection and all old mail.
DO $$ DECLARE definition text; anchor text:='INSERT INTO public.consultation_email_outbox(request_id,payload,registration_notification) VALUES(NEW.request_id,mail,true);'; BEGIN
 definition:=pg_get_functiondef('csat_internal.queue_registration_notification()'::regprocedure);
 IF position(anchor IN definition)=0 THEN RAISE EXCEPTION 'Unexpected registration trigger'; END IF;
 EXECUTE replace(definition,anchor,$replacement$
 INSERT INTO public.consultation_email_outbox(request_id,payload,registration_notification,use_reviewed_template) VALUES(NEW.request_id,mail,true,true);
 IF nullif(d->>'email','') IS NOT NULL THEN
  -- No names, phone, message or submitted links are echoed to an unverified email.
  PERFORM pg_advisory_xact_lock(hashtextextended('registration-receipt:'||lower(d->>'email'),0));
  IF (SELECT count(*) FROM public.registration_receipt_outbox o JOIN public.consultation_requests r USING(request_id)
   WHERE lower(r.data->>'email')=lower(d->>'email') AND r.created_at>now()-interval '24 hours')<3 THEN
   INSERT INTO public.registration_receipt_outbox(request_id) VALUES(NEW.request_id);
  END IF;
 END IF;
 $replacement$);
END $$;

CREATE FUNCTION public.claim_registration_email(p_id uuid,p_kind text,p_sender text,p_templates jsonb,p_reply_to text DEFAULT 'csattutor@gmail.com') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.consultation_email_outbox%ROWTYPE; receipt public.registration_receipt_outbox%ROWTYPE; d jsonb; vars jsonb; rendered jsonb; result jsonb;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('staff','receipt') OR p_sender IS NULL OR length(p_sender) NOT BETWEEN 3 AND 254 OR p_sender ~ E'[\r\n]'
 OR p_reply_to IS NULL OR p_reply_to !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Invalid mail configuration' USING ERRCODE='22023'; END IF;
 IF p_kind='staff' THEN
  SELECT * INTO o FROM public.consultation_email_outbox WHERE request_id=p_id FOR UPDATE;
  result:=public.claim_consultation_email(p_id,p_sender);
  IF result IS NULL THEN RETURN NULL; END IF;
  IF o.use_reviewed_template AND o.first_attempt_at IS NULL THEN
   SELECT data INTO STRICT d FROM public.consultation_requests WHERE request_id=p_id;
   vars:=jsonb_build_object('name',d->>'name','details',o.payload->>'text');
   rendered:=csat_internal.render_portal_email(p_templates->'registration_staff',vars,'https://portal.csatoj.vn/admin/consultations');
   UPDATE public.consultation_email_outbox SET payload=payload||rendered WHERE request_id=p_id RETURNING payload INTO rendered;
   result:=jsonb_set(result,'{payload}',rendered);
  END IF;
  RETURN result;
 END IF;
 SELECT * INTO receipt FROM public.registration_receipt_outbox WHERE request_id=p_id FOR UPDATE;
 IF NOT FOUND OR receipt.status IN ('accepted','manual_review') OR EXISTS(SELECT FROM public.email_reconciliations WHERE receipt_id=p_id AND outcome<>'checked') THEN RETURN NULL; END IF;
 IF receipt.status='sending' AND (receipt.lease_until>now() OR receipt.lease_until+interval '2 minutes'>now()) THEN RETURN NULL; END IF;
 IF receipt.first_attempt_at IS NULL AND EXISTS(SELECT FROM public.consultation_requests WHERE request_id=p_id AND created_at<now()-interval '7 days') THEN
  UPDATE public.registration_receipt_outbox SET status='manual_review',error_code='stale_unattempted' WHERE request_id=p_id; RETURN NULL;
 END IF;
 IF receipt.first_attempt_at IS NOT NULL AND (receipt.first_attempt_at<now()-interval '23 hours' OR receipt.attempts>=3) THEN
  UPDATE public.registration_receipt_outbox SET status='manual_review',error_code='retry_window_or_attempt_limit',lease_id=NULL,lease_until=NULL WHERE request_id=p_id; RETURN NULL;
 END IF;
 IF receipt.next_attempt_at>now() THEN RETURN NULL; END IF;
 IF receipt.first_attempt_at IS NULL THEN
  SELECT data INTO STRICT d FROM public.consultation_requests WHERE request_id=p_id;
  rendered:=csat_internal.render_portal_email(p_templates->CASE WHEN d->>'role'='parent' THEN 'registration_receipt' ELSE 'registration_student_receipt' END,'{}');
  receipt.payload:=rendered||jsonb_build_object('from',p_sender,'reply_to',p_reply_to,'to',jsonb_build_array(d->>'email'));
 END IF;
 UPDATE public.registration_receipt_outbox SET status='sending',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),
 lease_id=gen_random_uuid(),lease_until=now()+interval '3 minutes',next_attempt_at=now()+interval '5 minutes',payload=receipt.payload WHERE request_id=p_id RETURNING * INTO receipt;
 RETURN jsonb_build_object('request_id',p_id,'lease_id',receipt.lease_id,'payload',receipt.payload);
END $$;
REVOKE ALL ON FUNCTION public.claim_registration_email(uuid,text,text,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_registration_email(uuid,text,text,jsonb,text) TO service_role;

CREATE FUNCTION public.finish_registration_receipt(p_id uuid,p_lease uuid,p_provider text,p_error text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE public.registration_receipt_outbox SET status=CASE WHEN p_provider IS NOT NULL THEN 'accepted' WHEN attempts>=3 THEN 'manual_review' ELSE 'failed' END,
 provider_id=p_provider,error_code=CASE WHEN p_provider IS NULL THEN left(p_error,100) END,accepted_at=CASE WHEN p_provider IS NOT NULL THEN now() END,
 next_attempt_at=now()+interval '5 minutes',lease_id=NULL,lease_until=NULL WHERE request_id=p_id AND lease_id=p_lease AND status='sending';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.finish_registration_receipt(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_registration_receipt(uuid,uuid,text,text) TO service_role;
CREATE FUNCTION public.pending_registration_receipts(p_limit integer DEFAULT 20) RETURNS SETOF uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Invalid batch size' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT o.request_id FROM public.registration_receipt_outbox o
 WHERE o.status IN ('queued','failed','sending') AND o.next_attempt_at<=now() AND (o.status<>'sending' OR o.lease_until<=now())
 AND NOT EXISTS(SELECT FROM public.email_reconciliations r WHERE r.receipt_id=o.request_id AND r.outcome<>'checked')
 ORDER BY o.next_attempt_at,o.request_id LIMIT p_limit;
END $$;
REVOKE ALL ON FUNCTION public.pending_registration_receipts(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pending_registration_receipts(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.reconcile_email(p_kind text,p_id uuid,p_outcome text,p_note text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE state text; result uuid;
BEGIN
 PERFORM csat_internal.require_admin();
 IF p_outcome IS NULL OR p_outcome NOT IN ('checked','handled_elsewhere','provider_confirmed') OR p_note IS NULL OR length(trim(p_note)) NOT BETWEEN 3 AND 1000 THEN
  RAISE EXCEPTION 'Nội dung đối chiếu không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF p_kind='review' THEN SELECT status INTO state FROM public.review_email_outbox WHERE outbox_id=p_id FOR UPDATE;
 ELSIF p_kind='consultation' THEN SELECT status INTO state FROM public.consultation_email_outbox WHERE request_id=p_id FOR UPDATE;
 ELSIF p_kind='receipt' THEN SELECT status INTO state FROM public.registration_receipt_outbox WHERE request_id=p_id FOR UPDATE;
 ELSE RAISE EXCEPTION 'Loại email không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF state IS NULL THEN RAISE EXCEPTION 'Không tìm thấy email.' USING ERRCODE='P0002'; END IF;
 IF state NOT IN ('failed','manual_review','skipped') THEN RAISE EXCEPTION 'Chỉ đối chiếu thư lỗi hoặc cần kiểm tra.' USING ERRCODE='22023'; END IF;
 INSERT INTO public.email_reconciliations(review_outbox_id,consultation_id,receipt_id,outcome,note,actor_id)
 VALUES(CASE WHEN p_kind='review' THEN p_id END,CASE WHEN p_kind='consultation' THEN p_id END,CASE WHEN p_kind='receipt' THEN p_id END,p_outcome,trim(p_note),auth.uid()) RETURNING id INTO result;
 RETURN result;
END $$;

-- NULL retains the legacy monthly reminder semantics and immutable old payloads.
ALTER TABLE public.review_email_runs ADD COLUMN templates jsonb;

CREATE FUNCTION csat_internal.monthly_tutor_classes(p_day date) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('class_id',c.class_id,'class_name',c.name,'tutor_id',tu.tutor_id,'tutor_name',tu.name,'email',tu.email) ORDER BY c.class_id),'[]')
 FROM public.classes c JOIN public.tutors tu ON tu.tutor_id=csat_internal.tutor_on(c.class_id,p_day)
 WHERE c.status='active' AND (c.start_date IS NULL OR c.start_date<=p_day) AND (c.end_date IS NULL OR c.end_date>=p_day)
 AND tu.status='active' AND tu.is_deleted IS NOT TRUE
$$;
REVOKE ALL ON FUNCTION csat_internal.monthly_tutor_classes(date) FROM PUBLIC,anon,authenticated,service_role;


CREATE OR REPLACE FUNCTION public.review_email_work(p_action text,p_data jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE local_now timestamp:=now() AT TIME ZONE 'Asia/Ho_Chi_Minh'; m text; q jsonb; tutor_record record; r public.review_email_runs%ROWTYPE;
 settings public.parent_portal_settings%ROWTYPE; o public.review_email_outbox%ROWTYPE; content text; addr text; allowed boolean; remaining jsonb; recipient_name text; template_data jsonb; classes jsonb; rendered jsonb;
BEGIN
 IF p_action IN ('preview','prepare_manual') THEN PERFORM csat_internal.require_admin();
 ELSIF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Chỉ máy chủ gửi email.' USING ERRCODE='42501'; END IF;
 SELECT * INTO settings FROM public.parent_portal_settings WHERE singleton;
 IF p_action IN ('preview','prepare_manual') THEN
  m:=p_data->>'month';
  IF m IS NULL OR m !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Tháng không hợp lệ.' USING ERRCODE='22023'; END IF;
  allowed:=(m=to_char(local_now,'YYYY-MM') AND extract(day FROM local_now)>=28 AND (extract(day FROM local_now)>28 OR local_now::time>='08:00'))
   OR (m=to_char(local_now-interval '1 month','YYYY-MM') AND extract(day FROM local_now)<=7);
  q:=public.learning_month_queue(m); classes:=csat_internal.monthly_tutor_classes(local_now::date);
  IF p_action='preview' THEN RETURN jsonb_build_object('month',m,'queue',q,'tutor_classes',classes,'token',md5(m||q::text||classes::text),'allowed',allowed,
   'disabled',NOT settings.email_enabled,'existing',EXISTS(SELECT 1 FROM public.review_email_runs WHERE month=m),'previewed_at',now()); END IF;
  IF NOT allowed THEN RAISE EXCEPTION 'Ngoài thời gian phục hồi đợt nhắc.' USING ERRCODE='22023'; END IF;
  IF nullif(p_data->>'request_id','') IS NULL THEN RAISE EXCEPTION 'Thiếu mã thao tác.' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.review_email_runs WHERE request_id=(p_data->>'request_id')::uuid AND month<>m) THEN RAISE EXCEPTION 'Mã thao tác đã được dùng.' USING ERRCODE='23505'; END IF;
 END IF;
 IF NOT settings.email_enabled AND p_action<>'finish' THEN RETURN jsonb_build_object('disabled',true); END IF;
 IF p_action='status' THEN RETURN jsonb_build_object('disabled',false); END IF;
 IF p_action IN ('prepare','prepare_manual') THEN
  IF p_action='prepare' THEN
   IF extract(day FROM local_now)<>28 OR local_now::time<'08:00' THEN RETURN jsonb_build_object('outside_schedule',true); END IF;
   m:=to_char(local_now,'YYYY-MM');
  END IF;
  IF coalesce(p_data->>'origin','') !~ '^https://[^/]+$' OR coalesce(p_data->>'sender','')='' OR p_data->>'sender' ~ E'[\r\n]'
   OR coalesce(p_data->>'reply_to','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Thiếu cấu hình email.' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('review-email-'||m,0));
  IF EXISTS(SELECT 1 FROM public.review_email_runs WHERE month=m) THEN RETURN jsonb_build_object('existing',true); END IF;
  q:=public.learning_month_queue(m); classes:=csat_internal.monthly_tutor_classes(local_now::date);
  template_data:=p_data->'templates';
  IF template_data IS NOT NULL AND (jsonb_typeof(template_data)<>'object' OR NOT template_data ?& ARRAY['monthly_tutor','monthly_admin']) THEN RAISE EXCEPTION 'Invalid monthly templates' USING ERRCODE='22023'; END IF;
  IF p_action='prepare_manual' AND (p_data->>'token') IS DISTINCT FROM md5(m||q::text||classes::text) THEN RAISE EXCEPTION 'Danh sách đã thay đổi. Hãy xem trước lại.' USING ERRCODE='40001'; END IF;
  INSERT INTO public.review_email_runs(month,snapshot,sender,origin,admin_emails,reply_to,created_by,request_id,templates)
  VALUES(m,q,p_data->>'sender',p_data->>'origin',ARRAY(SELECT DISTINCT lower(trim(a)) FROM unnest(settings.admin_emails) a WHERE trim(a)<>''),p_data->>'reply_to',
   CASE WHEN p_action='prepare_manual' THEN auth.uid() END,CASE WHEN p_action='prepare_manual' THEN (p_data->>'request_id')::uuid END,template_data) RETURNING * INTO r;
  IF template_data IS NOT NULL THEN
   FOR tutor_record IN
    SELECT tu.tutor_id,tu.name,tu.email,jsonb_agg(jsonb_build_object('class_id',c.class_id,'class_name',c.name) ORDER BY c.name,c.class_id) AS classes
    FROM jsonb_array_elements(classes) x JOIN public.classes c ON c.class_id=(x->>'class_id')::uuid JOIN public.tutors tu ON tu.tutor_id=(x->>'tutor_id')::uuid
    GROUP BY tu.tutor_id,tu.name,tu.email LOOP
    addr:=lower(trim(coalesce(tutor_record.email,'')));
    -- Include every assigned active class, even without sessions or missing reviews.
    INSERT INTO public.review_email_outbox(month,kind,recipient_key,recipient,payload,status,error_code,targets)
    VALUES(m,'tutor',tutor_record.tutor_id::text,addr,'{}',
     CASE WHEN addr ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN 'queued' ELSE 'skipped' END,
     CASE WHEN addr !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN 'missing_email' END,tutor_record.classes);
   END LOOP;
  ELSE
  FOR tutor_record IN SELECT tu.tutor_id,tu.name,tu.email,jsonb_agg(x) AS students
   FROM jsonb_array_elements(q) x JOIN public.tutors tu ON tu.tutor_id=(x->>'tutor_id')::uuid
   WHERE x->>'status'<>'published' AND coalesce((x->>'actionable')::boolean,false) GROUP BY tu.tutor_id,tu.name,tu.email LOOP
   content:='Chào '||tutor_record.name||E',\n\nVui lòng hoàn thiện nhận xét tháng '||m||E' cho các học sinh sau:\n'||
    (SELECT string_agg('- '||(x->>'student_name')||' · '||(x->>'class_name')||' · '||CASE WHEN x->>'status'='draft' THEN 'Bản nháp' ELSE 'Chưa viết' END||E'\n'||
      r.origin||'/tutor/classes/'||(x->>'class_id')||'/students/'||(x->>'student_id')||'/review?month='||m,E'\n\n' ORDER BY x->>'class_name',x->>'student_name') FROM jsonb_array_elements(tutor_record.students) x)||
    E'\n\nVới tag sử dụng, hãy chọn dựa trên nội dung đã học và ghi biểu hiện hoặc bài làm cụ thể. Mỗi học sinh có một nhận xét theo từng lớp trong tháng; không cần nhập lại cho mỗi buổi học.'||
    E'\nĐăng nhập tài khoản gia sư để mở biểu mẫu. Lưu nháp khi đang soạn; kiểm tra nội dung trước khi chọn “Gửi nhận xét”. Thao tác gửi công bố nhận xét cho phụ huynh. Admin thực hiện chốt sổ học phí riêng.'||
    E'\n\nDanh sách lập lúc '||to_char(r.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI')||' (Việt Nam). Nếu đã hoàn tất sau thời điểm tổng hợp, bạn không cần nhập lại.';
   addr:=lower(trim(coalesce(tutor_record.email,'')));
   INSERT INTO public.review_email_outbox(month,kind,recipient_key,recipient,payload,status,error_code,targets)
   VALUES(m,'tutor',tutor_record.tutor_id::text,addr,jsonb_build_object('from',r.sender,'reply_to',r.reply_to,'to',jsonb_build_array(addr),'subject','CSAT · Nhắc nhận xét tháng '||m,'text',content),
    CASE WHEN addr ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN 'queued' ELSE 'skipped' END,
    CASE WHEN addr !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN 'missing_email' END,tutor_record.students);
  END LOOP;
  END IF;
  RETURN jsonb_build_object('prepared',true,'month',m);
 ELSIF p_action='admin' THEN
  FOR r IN SELECT run_row.* FROM public.review_email_runs run_row WHERE EXISTS(SELECT 1 FROM unnest(run_row.admin_emails) a WHERE NOT EXISTS(SELECT 1 FROM public.review_email_outbox d WHERE d.month=run_row.month AND d.kind='admin' AND d.recipient_key=lower(trim(a)))) ORDER BY month LOOP
   IF EXISTS(SELECT 1 FROM public.review_email_outbox WHERE month=r.month AND kind='tutor' AND attempts=0 AND status IN ('queued','sending','failed')
    AND NOT EXISTS(SELECT 1 FROM public.email_reconciliations n WHERE n.review_outbox_id=review_email_outbox.outbox_id AND n.outcome<>'checked')) THEN CONTINUE; END IF;
   content:='Tổng hợp nhận xét tháng '||r.month||' · danh sách lập lúc '||to_char(r.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI')||E' (Việt Nam).\n\n'||
    coalesce((SELECT string_agg(y.line,E'\n') FROM (
     SELECT coalesce(x->>'tutor_name','Chưa phân gia sư')||' · '||(x->>'class_name')||': đã công bố '||count(*) FILTER(WHERE x->>'status'='published')||
      ', nháp '||count(*) FILTER(WHERE x->>'status'='draft')||', chưa viết '||count(*) FILTER(WHERE x->>'status'='missing')||
      ', cần kiểm tra phân công '||count(*) FILTER(WHERE NOT coalesce((x->>'actionable')::boolean,false)) AS line
     FROM jsonb_array_elements(r.snapshot) x GROUP BY x->>'tutor_name',x->>'class_name' ORDER BY x->>'tutor_name',x->>'class_name') y),'Chưa có học sinh cần tổng hợp.')||
    E'\n\nLượt gửi nhắc gia sư tính đến '||to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI')||E' (Việt Nam):\n'||
    coalesce((SELECT string_agg(coalesce(t.name,email_row.recipient_key)||': '||CASE email_row.status WHEN 'accepted' THEN 'Nhà cung cấp đã tiếp nhận' WHEN 'failed' THEN 'Gửi lỗi' WHEN 'manual_review' THEN 'Cần kiểm tra' WHEN 'skipped' THEN 'Bỏ qua' WHEN 'sending' THEN 'Đang gửi' ELSE 'Chờ gửi' END||coalesce(' · '||email_row.error_code,''),E'\n' ORDER BY t.name)
      FROM public.review_email_outbox email_row LEFT JOIN public.tutors t ON t.tutor_id::text=email_row.recipient_key WHERE email_row.month=r.month AND email_row.kind='tutor'),'Không có gia sư cần nhắc.')||
    E'\n\nXem tiến độ hiện tại và nhật ký: '||r.origin||E'/admin/learning\nAdmin đối chiếu và chốt sổ thủ công. Nhận xét còn thiếu không tự chặn chốt sổ học phí.';
   IF r.templates IS NOT NULL THEN
    rendered:=csat_internal.render_portal_email(r.templates->'monthly_admin',jsonb_build_object('month',r.month,'details',content),r.origin||'/admin/learning');
   END IF;
   FOREACH addr IN ARRAY r.admin_emails LOOP
    INSERT INTO public.review_email_outbox(month,kind,recipient_key,recipient,payload)
    VALUES(r.month,'admin',lower(trim(addr)),lower(trim(addr)),jsonb_build_object('from',r.sender,'reply_to',r.reply_to,'to',jsonb_build_array(lower(trim(addr))),'subject','CSAT · Tổng hợp nhận xét tháng '||r.month,'text',content)||CASE WHEN r.templates IS NOT NULL THEN rendered ELSE '{}'::jsonb END)
    ON CONFLICT(month,kind,recipient_key) DO NOTHING;
   END LOOP;
  END LOOP;
  RETURN jsonb_build_object('ok',true);
 ELSIF p_action='claim' THEN
  UPDATE public.review_email_outbox email_row SET status='manual_review',error_code='stale_unattempted'
   FROM public.review_email_runs run_row WHERE run_row.month=email_row.month AND email_row.status='queued' AND email_row.first_attempt_at IS NULL
   AND ((email_row.kind='tutor' AND (run_row.created_at<now()-interval '7 days' OR run_row.month<>to_char(local_now,'YYYY-MM') AND local_now::date>(run_row.month||'-01')::date+interval '1 month 7 days'))
     OR (email_row.kind='admin' AND email_row.created_at<now()-interval '7 days'));
  UPDATE public.review_email_outbox SET status='manual_review',error_code='idempotency_window_expired' WHERE status IN ('failed','sending') AND first_attempt_at<now()-interval '23 hours';
  UPDATE public.review_email_outbox SET status='manual_review',error_code='attempts_exhausted' WHERE attempts>=3 AND (status='failed' OR (status='sending' AND lease_until<now()));
  LOOP
   SELECT * INTO o FROM public.review_email_outbox
   WHERE ((status IN ('queued','failed') AND next_attempt_at<=now() AND attempts<3) OR (status='sending' AND lease_until+interval '2 minutes'<=now() AND next_attempt_at<=now() AND attempts<3))
    AND (first_attempt_at IS NULL OR first_attempt_at>=now()-interval '23 hours')
    AND NOT EXISTS(SELECT 1 FROM public.email_reconciliations n WHERE n.review_outbox_id=review_email_outbox.outbox_id AND n.outcome<>'checked')
   ORDER BY CASE WHEN kind='tutor' THEN 0 ELSE 1 END,created_at,outbox_id FOR UPDATE SKIP LOCKED LIMIT 1;
   IF o.outbox_id IS NULL THEN RETURN NULL; END IF;
   SELECT * INTO STRICT r FROM public.review_email_runs WHERE month=o.month;
   IF o.kind='tutor' AND r.templates IS NOT NULL THEN
    IF o.targets IS NULL OR jsonb_array_length(o.targets)=0 OR NOT EXISTS(SELECT FROM public.tutors tu WHERE tu.tutor_id::text=o.recipient_key AND lower(trim(tu.email))=o.recipient AND tu.status='active' AND tu.is_deleted IS NOT TRUE)
     OR EXISTS(SELECT FROM jsonb_array_elements(o.targets) x WHERE NOT EXISTS(SELECT FROM public.classes c
      WHERE c.class_id=(x->>'class_id')::uuid AND c.status='active' AND csat_internal.tutor_on(c.class_id,local_now::date)::text=o.recipient_key
      AND (c.start_date IS NULL OR c.start_date<=local_now::date) AND (c.end_date IS NULL OR c.end_date>=local_now::date))) THEN
     UPDATE public.review_email_outbox SET status='manual_review',error_code='assignment_changed' WHERE outbox_id=o.outbox_id; CONTINUE;
    END IF;
    IF o.first_attempt_at IS NULL THEN
     SELECT tu.name INTO STRICT recipient_name FROM public.tutors tu WHERE tu.tutor_id::text=o.recipient_key;
     SELECT string_agg('- '||c.name,E'\n' ORDER BY c.name,c.class_id) INTO content FROM public.classes c JOIN jsonb_array_elements(o.targets) x ON c.class_id=(x->>'class_id')::uuid;
     rendered:=csat_internal.render_portal_email(r.templates->'monthly_tutor',jsonb_build_object('name',recipient_name,'month',o.month,'details',content,'snapshot_at',to_char(r.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI')),r.origin||'/tutor/classes');
     UPDATE public.review_email_outbox SET payload=rendered||jsonb_build_object('from',r.sender,'reply_to',r.reply_to,'to',jsonb_build_array(o.recipient)) WHERE outbox_id=o.outbox_id;
    END IF;
   ELSIF o.kind='tutor' THEN
    q:=public.learning_month_queue(o.month);
    IF o.targets IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(o.targets) x WHERE NOT EXISTS(
      SELECT 1 FROM jsonb_array_elements(q) y WHERE y->>'class_id'=x->>'class_id' AND y->>'student_id'=x->>'student_id'
       AND y->>'tutor_id'=o.recipient_key AND coalesce((y->>'actionable')::boolean,false)))
     OR NOT EXISTS(SELECT 1 FROM public.tutors WHERE tutor_id::text=o.recipient_key AND lower(trim(email))=o.recipient) THEN
     UPDATE public.review_email_outbox SET status='manual_review',error_code='assignment_changed' WHERE outbox_id=o.outbox_id; CONTINUE;
    END IF;
    IF o.first_attempt_at IS NULL THEN
     SELECT coalesce(jsonb_agg(y ORDER BY y->>'class_name',y->>'student_name',y->>'student_id'),'[]'::jsonb) INTO remaining
     FROM jsonb_array_elements(q) y JOIN jsonb_array_elements(o.targets) x
      ON y->>'class_id'=x->>'class_id' AND y->>'student_id'=x->>'student_id'
     WHERE y->>'status' IN ('missing','draft') AND coalesce((y->>'actionable')::boolean,false) AND y->>'tutor_id'=o.recipient_key;
     IF jsonb_array_length(remaining)=0 THEN
      UPDATE public.review_email_outbox SET status='skipped',error_code='already_completed' WHERE outbox_id=o.outbox_id; CONTINUE;
     END IF;
     SELECT * INTO STRICT r FROM public.review_email_runs WHERE month=o.month;
     SELECT name INTO recipient_name FROM public.tutors WHERE tutor_id::text=o.recipient_key;
     m:=o.month;
   content:='Chào '||recipient_name||E',\n\nVui lòng hoàn thiện nhận xét tháng '||m||E' cho các học sinh sau:\n'||
    (SELECT string_agg('- '||(x->>'student_name')||' · '||(x->>'class_name')||' · '||CASE WHEN x->>'status'='draft' THEN 'Bản nháp' ELSE 'Chưa viết' END||E'\n'||
      r.origin||'/tutor/classes/'||(x->>'class_id')||'/students/'||(x->>'student_id')||'/review?month='||m,E'\n\n' ORDER BY x->>'class_name',x->>'student_name') FROM jsonb_array_elements(remaining) x)||
    E'\n\nVới tag sử dụng, hãy chọn dựa trên nội dung đã học và ghi biểu hiện hoặc bài làm cụ thể. Mỗi học sinh có một nhận xét theo từng lớp trong tháng; không cần nhập lại cho mỗi buổi học.'||
    E'\nĐăng nhập tài khoản gia sư để mở biểu mẫu. Lưu nháp khi đang soạn; kiểm tra nội dung trước khi chọn “Gửi nhận xét”. Thao tác gửi công bố nhận xét cho phụ huynh. Admin thực hiện chốt sổ học phí riêng.'||
    E'\n\nDanh sách lập lúc '||to_char(r.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI')||' (Việt Nam). Nếu đã hoàn tất sau thời điểm tổng hợp, bạn không cần nhập lại.';
     -- Freeze the refreshed target list and text atomically with the first lease.
     -- Retry keeps exactly the same payload and provider idempotency key.
     UPDATE public.review_email_outbox SET targets=remaining,payload=jsonb_set(payload,'{text}',to_jsonb(content))
     WHERE outbox_id=o.outbox_id;
    END IF;
   END IF;
   UPDATE public.review_email_outbox SET status='sending',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),lease_id=gen_random_uuid(),lease_until=now()+interval '3 minutes',next_attempt_at=now()+interval '5 minutes'
    WHERE outbox_id=o.outbox_id RETURNING * INTO o;
   RETURN to_jsonb(o);
  END LOOP;
 ELSIF p_action='finish' THEN
  IF p_data->>'status' IS NULL OR p_data->>'status' NOT IN ('accepted','failed') THEN RAISE EXCEPTION 'Trạng thái không hợp lệ.' USING ERRCODE='22023'; END IF;
  UPDATE public.review_email_outbox SET status=CASE WHEN p_data->>'status'='failed' AND attempts>=3 THEN 'manual_review' ELSE p_data->>'status' END,
   provider_id=p_data->>'provider_id',error_code=left(p_data->>'error_code',100),accepted_at=CASE WHEN p_data->>'status'='accepted' THEN now() END,
   lease_until=NULL,next_attempt_at=now()+interval '5 minutes'
  WHERE outbox_id=(p_data->>'outbox_id')::uuid AND lease_id=(p_data->>'lease_id')::uuid AND status='sending';
  RETURN jsonb_build_object('updated',FOUND);
 ELSE RAISE EXCEPTION 'Thao tác không hợp lệ.' USING ERRCODE='22023'; END IF;
END $$;


REVOKE ALL ON FUNCTION public.review_email_work(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.review_email_work(text,jsonb) TO authenticated,service_role;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261107_37');
NOTIFY pgrst,'reload schema';
COMMIT;
