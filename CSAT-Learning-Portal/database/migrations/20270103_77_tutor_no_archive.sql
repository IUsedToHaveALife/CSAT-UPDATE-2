BEGIN;
DO $$
DECLARE d text := pg_get_functiondef('public.admin_start_account_removal(text,uuid,text,uuid,integer)'::regprocedure);
BEGIN
 IF EXISTS (SELECT FROM csat_internal.account_removal_operations WHERE mode='archive' AND state='pending')
 THEN RAISE EXCEPTION 'Cần đối soát các yêu cầu lưu trữ đang chờ trước khi nâng cấp.'; END IF;
 IF strpos(d,$q$p_mode NOT IN ('archive','hard')$q$)=0 OR strpos(d,$q$UPDATE public.tutors SET is_deleted=true,status='inactive'$q$)=0
 THEN RAISE EXCEPTION 'Unexpected account removal function'; END IF;
 d:=replace(d,$q$p_mode NOT IN ('archive','hard')$q$,$q$p_mode <> 'hard'$q$);
 d:=replace(d,$q$UPDATE public.tutors SET is_deleted=true,status='inactive'$q$,$q$UPDATE public.tutors SET status='inactive'$q$);
 d:=replace(d,'Gia sư đã lưu trữ hoặc xóa','Gia sư đã xóa');
 EXECUTE d;
END $$;
-- Preserve the identity and its existing login restrictions. Never recreate assignments.
UPDATE public.tutors SET status='inactive',is_deleted=false WHERE is_deleted;
UPDATE public.tutors SET is_deleted=false WHERE is_deleted IS NULL;
ALTER TABLE public.tutors ALTER COLUMN is_deleted SET NOT NULL,
 ADD CONSTRAINT tutor_no_archive CHECK(NOT is_deleted);
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270103_77');
COMMIT;
