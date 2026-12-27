BEGIN;
-- Archive original rows and corrections together before removing them from all readers.
LOCK TABLE public.student_reviews,public.review_corrections IN ACCESS EXCLUSIVE MODE;
CREATE TABLE csat_internal.retired_session_reviews AS
 SELECT r.review_id,to_jsonb(r) original,
 (SELECT jsonb_agg(to_jsonb(c)) FROM public.review_corrections c WHERE c.review_id=r.review_id) corrections
 FROM public.student_reviews r WHERE r.review_period='session';
REVOKE ALL ON csat_internal.retired_session_reviews FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE public.review_corrections DISABLE TRIGGER immutable_correction;
DELETE FROM public.review_corrections WHERE review_id IN (SELECT review_id FROM csat_internal.retired_session_reviews);
ALTER TABLE public.review_corrections ENABLE TRIGGER immutable_correction;
ALTER TABLE public.student_reviews DISABLE TRIGGER guard_student_review_write;
DELETE FROM public.student_reviews WHERE review_period='session';
ALTER TABLE public.student_reviews ENABLE TRIGGER guard_student_review_write;
ALTER TABLE public.student_reviews ADD CONSTRAINT periodic_only CHECK(review_period <> 'session' AND session_id IS NULL);

CREATE TABLE csat_internal.period_review_edits(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, review_id uuid NOT NULL,
 author uuid NOT NULL, admin boolean NOT NULL, stamp timestamptz NOT NULL,
 previous jsonb NOT NULL, current_text jsonb NOT NULL
);
CREATE INDEX ON csat_internal.period_review_edits(review_id,id DESC);
REVOKE ALL ON csat_internal.period_review_edits FROM PUBLIC,anon,authenticated,service_role;
-- Allow only the six editorial fields on published reviews, retaining the existing removal guard.
DO $$
DECLARE src text:=pg_get_functiondef('public.guard_student_review_write()'::regprocedure);
BEGIN
 IF strpos(src,'IF NOT csat_internal.account_removal_write_allowed')=0 THEN RAISE EXCEPTION 'Unexpected review guard'; END IF;
 EXECUTE replace(src,'IF NOT csat_internal.account_removal_write_allowed',$body$
 IF TG_OP='UPDATE' AND public.is_admin() AND
 (to_jsonb(OLD)-ARRAY['general_assessment','summary_done','summary_blocker','summary_next','learning_attitude','logical_thinking']) =
 (to_jsonb(NEW)-ARRAY['general_assessment','summary_done','summary_blocker','summary_next','learning_attitude','logical_thinking'])
 THEN NULL;
 ELSIF NOT csat_internal.account_removal_write_allowed$body$);
END $$;

CREATE FUNCTION csat_internal.record_period_edit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE before_text jsonb; after_text jsonb;
BEGIN
 before_text:=jsonb_build_array(OLD.general_assessment,OLD.summary_done,OLD.summary_blocker,OLD.summary_next,OLD.learning_attitude,OLD.logical_thinking);
 after_text:=jsonb_build_array(NEW.general_assessment,NEW.summary_done,NEW.summary_blocker,NEW.summary_next,NEW.learning_attitude,NEW.logical_thinking);
 IF before_text IS DISTINCT FROM after_text AND auth.uid() IS NOT NULL THEN
 INSERT INTO csat_internal.period_review_edits(review_id,author,admin,stamp,previous,current_text)
 VALUES(NEW.review_id,auth.uid(),public.is_admin() IS TRUE,NEW.updated_at,before_text,after_text);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER record_period_edit AFTER UPDATE ON public.student_reviews FOR EACH ROW EXECUTE FUNCTION csat_internal.record_period_edit();

CREATE FUNCTION public.admin_edit_period_review(p_student uuid,p_id uuid,p_version timestamptz,p_text text[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM csat_internal.require_admin();
 IF array_ndims(p_text) IS DISTINCT FROM 1 OR cardinality(p_text)<>6 OR array_lower(p_text,1)<>1
 OR EXISTS(SELECT FROM unnest(p_text) WITH ORDINALITY x(v,n) WHERE v IS NULL OR length(v)>CASE WHEN n BETWEEN 2 AND 4 THEN 240 ELSE 3000 END)
 OR btrim(array_to_string(p_text,''))='' THEN RAISE EXCEPTION 'Kiểm tra nội dung nhận xét.'; END IF;
 UPDATE public.student_reviews SET general_assessment=p_text[1],summary_done=p_text[2],summary_blocker=p_text[3],
 summary_next=p_text[4],learning_attitude=p_text[5],logical_thinking=p_text[6]
 WHERE review_id=p_id AND student_id=p_student AND updated_at=p_version AND review_period IN ('month','week','day');
 IF NOT FOUND THEN RAISE EXCEPTION 'Nhận xét đã thay đổi. Hãy tải lại trước khi sửa.' USING ERRCODE='40001'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.admin_edit_period_review(uuid,uuid,timestamptz,text[]) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_edit_period_review(uuid,uuid,timestamptz,text[]) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270109_83');
NOTIFY pgrst,'reload schema';
COMMIT;
