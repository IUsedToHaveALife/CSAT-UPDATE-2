BEGIN;

-- Allow the assigned active tutor to revise their own published review.
-- Ownership, class scope, enrollment and optimistic locking remain enforced.
CREATE OR REPLACE FUNCTION public.guard_student_review_write()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP='UPDATE' AND public.is_admin() IS NOT TRUE AND current_user NOT IN ('postgres','service_role') THEN
    IF NEW.review_id IS DISTINCT FROM OLD.review_id
      OR NEW.tutor_id IS DISTINCT FROM OLD.tutor_id
      OR NEW.class_id IS DISTINCT FROM OLD.class_id
      OR NEW.student_id IS DISTINCT FROM OLD.student_id
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Cannot change review ownership.' USING ERRCODE='42501';
    END IF;
  END IF;
  NEW.updated_at := clock_timestamp();
  IF TG_OP='INSERT' THEN NEW.created_at := NEW.updated_at; END IF;
  RETURN NEW;
END $$;

DROP POLICY IF EXISTS "Tutor_Update_Draft_Reviews" ON public.student_reviews;
CREATE POLICY "Tutor_Update_Assigned_Reviews" ON public.student_reviews FOR UPDATE TO authenticated
USING (tutor_id=public.current_tutor_id() AND EXISTS (
  SELECT 1 FROM public.classes c JOIN public.class_students_current cs ON cs.class_id=c.class_id
  JOIN public.students s ON s.student_id=cs.student_id
  WHERE c.class_id=student_reviews.class_id AND cs.student_id=student_reviews.student_id
    AND c.tutor_id=public.current_tutor_id() AND cs.status='active' AND s.is_deleted IS NOT TRUE
)) WITH CHECK (tutor_id=public.current_tutor_id() AND EXISTS (
  SELECT 1 FROM public.classes c JOIN public.class_students_current cs ON cs.class_id=c.class_id
  JOIN public.students s ON s.student_id=cs.student_id
  WHERE c.class_id=student_reviews.class_id AND cs.student_id=student_reviews.student_id
    AND c.tutor_id=public.current_tutor_id() AND cs.status='active' AND s.is_deleted IS NOT TRUE
));

CREATE OR REPLACE FUNCTION public.save_student_review(
 p_review_id uuid,p_student_id uuid,p_class_id uuid,p_expected_updated_at timestamptz,
 p_month_year text,p_context text,p_general text,p_attitude text,p_logical text,p_status text,p_tags jsonb,
 p_review_period text DEFAULT 'month',p_period_start date DEFAULT NULL,p_session_id uuid DEFAULT NULL,
 p_summary_done text DEFAULT NULL,p_summary_blocker text DEFAULT NULL,p_summary_next text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE actor uuid:=public.current_tutor_id(); prior public.student_reviews; saved public.student_reviews;
BEGIN
 IF actor IS NULL OR NOT public.is_current_class_tutor(p_class_id) OR NOT EXISTS (
   SELECT 1 FROM public.class_students_current cs JOIN public.students s USING(student_id)
   WHERE cs.class_id=p_class_id AND cs.student_id=p_student_id AND cs.status='active' AND s.is_deleted IS NOT TRUE
 ) THEN RAISE EXCEPTION 'Review access denied.' USING ERRCODE='42501'; END IF;
 IF p_review_id IS NULL OR p_month_year IS NULL OR p_month_year !~ '^(19|20|21)[0-9]{2}-(0[1-9]|1[0-2])$'
  OR p_context IS NULL OR p_general IS NULL OR p_attitude IS NULL OR p_logical IS NULL
  OR length(p_context)>120 OR greatest(length(p_general),length(p_attitude),length(p_logical))>3000
  OR public.valid_student_review_tags(p_tags,p_status) IS NOT TRUE THEN
  RAISE EXCEPTION 'Invalid review.' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('review-'||p_review_id::text,0));
 SELECT * INTO prior FROM public.student_reviews WHERE review_id=p_review_id;
 IF FOUND AND (prior.tutor_id IS DISTINCT FROM actor OR prior.class_id<>p_class_id OR prior.student_id<>p_student_id) THEN
  RAISE EXCEPTION 'Review access denied.' USING ERRCODE='42501';
 END IF;
 p_summary_done:=coalesce(p_summary_done,prior.summary_done,''); p_summary_blocker:=coalesce(p_summary_blocker,prior.summary_blocker,''); p_summary_next:=coalesce(p_summary_next,prior.summary_next,'');
 IF jsonb_array_length(p_tags)=0 AND NOT ((p_general||p_attitude||p_logical||p_summary_done||p_summary_blocker||p_summary_next) ~ '[^[:space:]]') THEN RAISE EXCEPTION 'A review needs content.' USING ERRCODE='22023'; END IF;
 IF prior.review_id IS NOT NULL THEN
  IF (prior.review_period,prior.period_start,prior.session_id,prior.month_year) IS DISTINCT FROM (p_review_period,p_period_start,p_session_id,p_month_year) THEN RAISE EXCEPTION 'Cannot move a review to another period.' USING ERRCODE='22023'; END IF;
  IF prior.review_status=p_status AND prior.review_context=p_context AND prior.review_tags=p_tags AND coalesce(prior.general_assessment,'')=p_general AND coalesce(prior.learning_attitude,'')=p_attitude AND coalesce(prior.logical_thinking,'')=p_logical AND prior.summary_done=p_summary_done AND prior.summary_blocker=p_summary_blocker AND prior.summary_next=p_summary_next THEN RETURN to_jsonb(prior); END IF;
  IF prior.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Review changed in another session.' USING ERRCODE='40001'; END IF;
  UPDATE public.student_reviews SET review_context=p_context,review_tags=p_tags,general_assessment=p_general,learning_attitude=p_attitude,logical_thinking=p_logical,review_status=p_status,summary_done=p_summary_done,summary_blocker=p_summary_blocker,summary_next=p_summary_next WHERE review_id=p_review_id AND tutor_id=actor AND updated_at=p_expected_updated_at RETURNING * INTO saved;
  IF NOT FOUND THEN RAISE EXCEPTION 'Review changed in another session.' USING ERRCODE='40001'; END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'Draft is unavailable.' USING ERRCODE='40001'; END IF;
  INSERT INTO public.student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_context,general_assessment,learning_attitude,logical_thinking,review_status,review_tags,review_period,period_start,session_id,summary_done,summary_blocker,summary_next) VALUES(p_review_id,p_student_id,actor,p_class_id,p_month_year,p_context,p_general,p_attitude,p_logical,p_status,p_tags,p_review_period,p_period_start,p_session_id,p_summary_done,p_summary_blocker,p_summary_next) RETURNING * INTO saved;
 END IF;
 RETURN to_jsonb(saved);
END $$;

INSERT INTO csat_internal.schema_migrations(version) VALUES('20270115_89_review_edit');
NOTIFY pgrst,'reload schema';
COMMIT;
