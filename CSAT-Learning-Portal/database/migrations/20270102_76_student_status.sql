BEGIN;
-- Do not reactivate an old account with live permissions or ambiguous enrollment.
DO $$
BEGIN
 IF EXISTS (SELECT FROM public.students s WHERE s.is_deleted AND (
    EXISTS (SELECT FROM public.class_enrollments e WHERE e.student_id=s.student_id AND left_on IS NULL)
    OR EXISTS (SELECT FROM public.class_students c WHERE c.student_id=s.student_id AND c.status='active')
    OR EXISTS (SELECT FROM public.parent_student_links l WHERE l.student_id=s.student_id)
    OR EXISTS (SELECT FROM public.student_oj_accounts a WHERE a.student_id=s.student_id AND a.state='active')))
 THEN RAISE EXCEPTION 'Cần rà soát liên kết lớp, phụ huynh hoặc OJ của hồ sơ cũ.'; END IF;
 IF to_regclass('csat_internal.student_departures') IS NOT NULL THEN
   IF EXISTS(SELECT FROM csat_internal.student_departures x JOIN public.students s ON s.student_id=x.student
      WHERE s.is_deleted AND x.kind='pause' AND x.resolved IS NULL)
   THEN RAISE EXCEPTION 'Cần rà soát lịch học lại của hồ sơ cũ.'; END IF;
   UPDATE public.students s SET status=CASE
     WHEN EXISTS (SELECT FROM public.class_enrollments e WHERE e.student_id=s.student_id AND e.left_on IS NULL) THEN 'Đang học'
     WHEN EXISTS (SELECT FROM csat_internal.student_departures x WHERE x.student=s.student_id AND x.kind='pause' AND x.resolved IS NULL) THEN 'Tạm dừng'
     WHEN (SELECT coalesce(x.resolution,x.kind) FROM csat_internal.student_departures x WHERE x.student=s.student_id
           ORDER BY coalesce(x.resolved,x.day) DESC,x.day DESC LIMIT 1)='finish' THEN 'Hoàn thành'
     ELSE s.status END
   WHERE NOT s.is_deleted AND EXISTS(SELECT FROM csat_internal.student_departures x WHERE x.student=s.student_id);
 END IF;
END $$;
UPDATE public.students SET status=CASE WHEN is_deleted THEN 'Đã nghỉ'
  WHEN status='Nghỉ học' THEN 'Đã nghỉ'
  WHEN status='Bảo lưu' THEN 'Tạm dừng' ELSE 'Đang học' END,
  is_deleted=false,deleted_at=NULL,revision=revision+1
 WHERE is_deleted OR status IS NULL OR status IN ('Bảo lưu','Sắp học','Chưa xếp lớp','Nghỉ học');
UPDATE public.students SET is_deleted=false WHERE is_deleted IS NULL;
UPDATE public.students s SET status='Đang học',revision=revision+1
 WHERE status<>'Đang học' AND EXISTS(SELECT FROM public.class_enrollments e WHERE e.student_id=s.student_id AND e.left_on IS NULL);
ALTER TABLE public.students ALTER COLUMN status SET NOT NULL, ALTER COLUMN status SET DEFAULT 'Đang học',
 ALTER COLUMN is_deleted SET NOT NULL,
 ADD CONSTRAINT student_status_allowed CHECK(status IN ('Đang học','Đã nghỉ','Tạm dừng','Hoàn thành')),
 ADD CONSTRAINT student_no_archive CHECK(NOT is_deleted AND deleted_at IS NULL);

-- Retain the shared tutor and parent workflow, including the family migration.
DO $$
DECLARE d text:=pg_get_functiondef('public.admin_start_account_removal(text,uuid,text,uuid,integer)'::regprocedure);
BEGIN
 IF strpos(d, $q$IF p_kind='student' AND p_mode='archive' THEN$q$)=0
    OR strpos(d,$q$(p_kind='parent' AND p_mode<>'hard')$q$)=0 THEN RAISE EXCEPTION 'Unexpected removal function'; END IF;
 d:=replace(d,$q$(p_kind='parent' AND p_mode<>'hard')$q$,$q$(p_kind IN ('parent','student') AND p_mode<>'hard')$q$);
 d:=regexp_replace(d,$q$IF p_kind='student' AND p_mode='archive' THEN.*?ELSIF p_kind='student' THEN$q$,$q$IF p_kind='student' THEN$q$);
 IF strpos(d,'UPDATE public.students SET is_deleted=true')>0 THEN RAISE EXCEPTION 'Unexpected archive branch'; END IF;
 EXECUTE d;
END $$;

-- Other Portal writers use the same RPC as the local form.
CREATE OR REPLACE FUNCTION public.admin_save_student(p_student_id uuid,p_data jsonb,p_revision integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE paused boolean:=false; current_status text;
BEGIN
 PERFORM csat_internal.require_admin();
 IF p_data ? 'is_deleted' THEN RAISE EXCEPTION 'Trường không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF p_data ? 'status' THEN
   IF p_student_id IS NULL AND p_data->>'status' IS DISTINCT FROM 'Đang học'
   THEN RAISE EXCEPTION 'Học viên mới bắt đầu ở trạng thái Đang học.' USING ERRCODE='22023'; END IF;
   SELECT status INTO current_status FROM public.students WHERE student_id=p_student_id FOR UPDATE;
   IF p_student_id IS NOT NULL AND current_status IS DISTINCT FROM p_data->>'status' THEN
     IF to_regclass('csat_internal.student_departures') IS NOT NULL THEN
       SELECT EXISTS(SELECT FROM csat_internal.student_departures WHERE student=p_student_id AND kind='pause' AND resolved IS NULL) INTO paused;
     END IF;
     IF paused OR EXISTS(SELECT FROM public.class_enrollments WHERE student_id=p_student_id AND left_on IS NULL)
     THEN RAISE EXCEPTION 'Hãy thay đổi trạng thái qua thao tác của lớp.' USING ERRCODE='22023'; END IF;
   END IF;
 END IF;
 RETURN csat_internal.save_student_profile(p_student_id,p_data,p_revision);
END $$;

CREATE FUNCTION csat_internal.sync_enrollment_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE next_status text;
BEGIN
 IF TG_OP='INSERT' AND NEW.left_on IS NOT NULL THEN RETURN NEW; END IF;
 IF NEW.left_on IS NULL THEN next_status:='Đang học';
 ELSIF OLD.left_on IS NOT NULL OR EXISTS(SELECT FROM public.class_enrollments WHERE student_id=NEW.student_id AND left_on IS NULL) THEN RETURN NEW;
 ELSE
   next_status:='Đã nghỉ';
   IF to_regclass('csat_internal.student_departures') IS NOT NULL THEN
     IF EXISTS(SELECT FROM csat_internal.student_departures WHERE student=NEW.student_id AND kind='pause' AND resolved IS NULL)
     THEN next_status:='Tạm dừng'; END IF;
   END IF;
 END IF;
 UPDATE public.students SET status=next_status,revision=revision+1
 WHERE student_id=NEW.student_id AND status<>next_status;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.sync_enrollment_status() FROM PUBLIC;
CREATE TRIGGER sync_enrollment_status AFTER INSERT OR UPDATE OF left_on ON public.class_enrollments
 FOR EACH ROW EXECUTE FUNCTION csat_internal.sync_enrollment_status();

INSERT INTO csat_internal.schema_migrations(version) VALUES('20270102_76');
COMMIT;
