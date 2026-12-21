BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261106_35') THEN RAISE EXCEPTION 'Apply migration 35 first'; END IF;
 IF NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20260914_19') OR NOT EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261105_34') THEN RAISE EXCEPTION 'Apply migrations 19 and 34 first'; END IF;
 IF EXISTS(SELECT FROM csat_internal.schema_migrations WHERE version='20261107_36') THEN RAISE EXCEPTION 'Migration 36 already applied'; END IF;
END $$;

ALTER TABLE public.consultation_email_outbox ADD COLUMN registration_notification boolean NOT NULL DEFAULT false;

-- Persist the notification in the same transaction as a new v2 registration.
-- No backfill: existing registrations, payloads and delivery evidence stay intact.
CREATE FUNCTION csat_internal.queue_registration_notification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d jsonb:=NEW.data; content text; mail jsonb;
BEGIN
 IF d->'schema_version' IS DISTINCT FROM '2'::jsonb THEN RETURN NEW; END IF;
 content:=concat_ws(E'\n',
  'Mã đơn: '||NEW.request_id::text,
  'Thời gian: '||to_char(NEW.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI')||' (Việt Nam)',
  'Người gửi: '||CASE d->>'role' WHEN 'parent' THEN 'Phụ huynh' ELSE 'Học sinh' END,
  'Tên liên hệ: '||(d->>'name'), 'Điện thoại: '||(d->>'phone'),
  'Email: '||coalesce(nullif(d->>'email',''),'Không cung cấp'),
  'Cấp học: '||CASE d->>'level' WHEN 'primary' THEN 'Tiểu học' WHEN 'thcs' THEN 'THCS' ELSE 'THPT' END,
  'Lớp / năm học: '||coalesce(nullif(d->>'school_year',''),'Chưa cung cấp'),
  'Khóa quan tâm: '||CASE d->>'course' WHEN 'A' THEN 'A — Nhập môn' WHEN 'B' THEN 'B — Thi đấu cơ bản' WHEN 'C' THEN 'C — Thi đấu nâng cao' WHEN 'E' THEN 'E — Chủ lực' WHEN 'K' THEN 'K — Học riêng / tùy chọn' ELSE 'Cần tư vấn thêm' END,
  'Mục tiêu: '||CASE d->>'goal' WHEN 'beginner' THEN 'Bắt đầu học lập trình' WHEN 'thcs' THEN 'HSG THCS' WHEN 'specialist' THEN 'Chuyên Tin' WHEN 'province' THEN 'HSG tỉnh THPT' ELSE 'Khám phá, cần tư vấn' END,
  'Nền tảng: '||CASE d->>'background' WHEN 'none' THEN 'Chưa học lập trình' WHEN 'syntax' THEN 'Đang làm quen cú pháp' WHEN 'independent' THEN 'Đã tự giải một số bài' ELSE 'Chưa rõ, muốn trao đổi' END,
  'Nguồn: '||(d->>'source_path'),'',coalesce(nullif(d->>'message',''),'Không có lời nhắn.'),'',
  'Người gửi đã đồng ý lưu thông tin và liên hệ tư vấn.',
  'Quản lý đơn: https://portal.csatoj.vn/admin/consultations');
 mail:=jsonb_build_object('to',jsonb_build_array('csattutor@gmail.com','canhthotho2007@gmail.com','phantranthiennhan1310@gmail.com'),
  'subject','[CSAT] Đơn đăng ký mới · '||NEW.request_id::text,'text',content);
 IF nullif(d->>'email','') IS NOT NULL THEN mail:=mail||jsonb_build_object('reply_to',d->>'email'); END IF;
 INSERT INTO public.consultation_email_outbox(request_id,payload,registration_notification) VALUES(NEW.request_id,mail,true);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.queue_registration_notification() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER registration_notification AFTER INSERT ON public.consultation_requests
 FOR EACH ROW EXECUTE FUNCTION csat_internal.queue_registration_notification();

-- Retire the unused intake v1 writer. Existing v1 outbox rows can still finish.
REVOKE ALL ON FUNCTION public.submit_consultation(uuid,jsonb,text,jsonb) FROM service_role;

-- Candidates only: claim_consultation_email still locks, checks reconciliation,
-- freezes sender/payload and enforces the lease/attempt/idempotency window.
CREATE FUNCTION public.pending_consultation_emails(p_limit integer DEFAULT 20) RETURNS SETOF uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Invalid batch size' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT o.request_id FROM public.consultation_email_outbox o
 WHERE o.registration_notification AND o.status IN ('queued','failed','sending') AND o.next_attempt_at<=now()
 AND (o.status<>'sending' OR o.lease_until<=now())
 AND NOT EXISTS(SELECT FROM public.email_reconciliations r WHERE r.consultation_id=o.request_id AND r.outcome<>'checked')
 ORDER BY o.next_attempt_at,o.request_id LIMIT p_limit;
END $$;
REVOKE ALL ON FUNCTION public.pending_consultation_emails(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pending_consultation_emails(integer) TO service_role;

INSERT INTO csat_internal.schema_migrations(version) VALUES('20261107_36');
NOTIFY pgrst,'reload schema';
COMMIT;
