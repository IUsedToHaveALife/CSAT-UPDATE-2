BEGIN;

-- Existing rows are monthly. Dates are local calendar dates. A week belongs
-- to the month containing its Monday, including at the turn of the year.
ALTER TABLE public.student_reviews
 ADD COLUMN review_period text NOT NULL DEFAULT 'month',
 ADD COLUMN period_start date,
 ADD COLUMN session_id uuid REFERENCES public.sessions(session_id) ON DELETE RESTRICT,
 ADD COLUMN summary_done text NOT NULL DEFAULT '',
 ADD COLUMN summary_blocker text NOT NULL DEFAULT '',
 ADD COLUMN summary_next text NOT NULL DEFAULT '',
 ADD CONSTRAINT review_period_valid CHECK (
   (review_period='month' AND period_start IS NULL AND session_id IS NULL)
   OR (review_period IN ('week','day','session') AND period_start IS NOT NULL
     AND month_year=to_char(period_start,'YYYY-MM')
     AND (review_period='session')=(session_id IS NOT NULL)
     AND (review_period<>'week' OR extract(isodow FROM period_start)=1))
 ),
 ADD CONSTRAINT review_summary_valid CHECK (
   greatest(length(summary_done),length(summary_blocker),length(summary_next))<=240
   AND (review_status='draft' OR (summary_done='' AND summary_blocker='' AND summary_next='')
    OR (summary_done ~ '[^[:space:]]' AND summary_blocker ~ '[^[:space:]]' AND summary_next ~ '[^[:space:]]'))
 );

-- Migration 10 also accepted equivalent unique constraints under legacy names.
DO $$ DECLARE k name; BEGIN
 FOR k IN SELECT conname FROM pg_constraint WHERE conrelid='public.student_reviews'::regclass
  AND contype='u' AND pg_get_constraintdef(oid)='UNIQUE (student_id, month_year, class_id)'
 LOOP EXECUTE format('ALTER TABLE public.student_reviews DROP CONSTRAINT %I',k); END LOOP;
END $$;
CREATE UNIQUE INDEX student_reviews_month_idx ON public.student_reviews(student_id,month_year,class_id) WHERE review_period='month';
CREATE UNIQUE INDEX student_reviews_date_idx ON public.student_reviews(student_id,class_id,review_period,period_start) WHERE review_period IN ('week','day');
CREATE UNIQUE INDEX student_reviews_session_idx ON public.student_reviews(student_id,session_id) WHERE review_period='session';

-- Apply session scope on direct RLS writes too. Reassignment / account removal
-- may change only tutor_id and must still work for historical sessions.
CREATE FUNCTION csat_internal.check_review_session() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.review_period='session' AND NOT EXISTS (
   SELECT 1 FROM public.sessions s
    WHERE s.session_id=NEW.session_id AND s.class_id=NEW.class_id AND s.date=NEW.period_start
    AND s.status<>'cancelled' AND s.date+s.end_time <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')
    AND EXISTS (SELECT 1 FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=NEW.student_id)
 ) THEN RAISE EXCEPTION 'Buổi học chưa kết thúc hoặc không thuộc hồ sơ này.' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.check_review_session() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER check_review_session BEFORE INSERT OR UPDATE OF review_period,period_start,session_id,review_status,class_id,student_id
 ON public.student_reviews FOR EACH ROW EXECUTE FUNCTION csat_internal.check_review_session();

-- Default arguments retain the legacy monthly call. Serialize retries by ID,
-- then use the original optimistic timestamp check and invoker RLS.
DROP FUNCTION public.save_student_review(uuid,uuid,uuid,timestamptz,text,text,text,text,text,text,jsonb);
CREATE FUNCTION public.save_student_review(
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
 p_summary_done:=coalesce(p_summary_done,prior.summary_done,'');
 p_summary_blocker:=coalesce(p_summary_blocker,prior.summary_blocker,'');
 p_summary_next:=coalesce(p_summary_next,prior.summary_next,'');
 IF jsonb_array_length(p_tags)=0 AND NOT ((p_general||p_attitude||p_logical||p_summary_done||p_summary_blocker||p_summary_next) ~ '[^[:space:]]') THEN
  RAISE EXCEPTION 'A review needs content.' USING ERRCODE='22023';
 END IF;
 IF prior.review_id IS NOT NULL THEN
  IF (prior.review_period,prior.period_start,prior.session_id,prior.month_year) IS DISTINCT FROM
     (p_review_period,p_period_start,p_session_id,p_month_year) THEN
   RAISE EXCEPTION 'Cannot move a review to another period.' USING ERRCODE='22023';
  END IF;
  IF prior.review_status=p_status AND prior.review_context=p_context AND prior.review_tags=p_tags
   AND coalesce(prior.general_assessment,'')=p_general AND coalesce(prior.learning_attitude,'')=p_attitude
   AND coalesce(prior.logical_thinking,'')=p_logical AND prior.summary_done=p_summary_done
   AND prior.summary_blocker=p_summary_blocker AND prior.summary_next=p_summary_next THEN RETURN to_jsonb(prior); END IF;
  IF prior.review_status='published' THEN RAISE EXCEPTION 'Review already published.' USING ERRCODE='23505'; END IF;
  UPDATE public.student_reviews SET review_context=p_context,review_tags=p_tags,general_assessment=p_general,
   learning_attitude=p_attitude,logical_thinking=p_logical,review_status=p_status,
   summary_done=p_summary_done,summary_blocker=p_summary_blocker,summary_next=p_summary_next
   WHERE review_id=p_review_id AND tutor_id=actor AND updated_at=p_expected_updated_at RETURNING * INTO saved;
  IF NOT FOUND THEN RAISE EXCEPTION 'Review changed in another session.' USING ERRCODE='40001'; END IF;
 ELSE
  IF p_expected_updated_at IS NOT NULL THEN RAISE EXCEPTION 'Draft is unavailable.' USING ERRCODE='40001'; END IF;
  INSERT INTO public.student_reviews(review_id,student_id,tutor_id,class_id,month_year,review_context,
   general_assessment,learning_attitude,logical_thinking,review_status,review_tags,
   review_period,period_start,session_id,summary_done,summary_blocker,summary_next)
  VALUES(p_review_id,p_student_id,actor,p_class_id,p_month_year,p_context,p_general,p_attitude,p_logical,p_status,p_tags,
   p_review_period,p_period_start,p_session_id,p_summary_done,p_summary_blocker,p_summary_next) RETURNING * INTO saved;
 END IF;
 RETURN to_jsonb(saved);
END $$;
REVOKE ALL ON FUNCTION public.save_student_review(uuid,uuid,uuid,timestamptz,text,text,text,text,text,text,jsonb,text,date,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.save_student_review(uuid,uuid,uuid,timestamptz,text,text,text,text,text,text,jsonb,text,date,uuid,text,text,text) TO authenticated;

-- Distinguish two sessions on the same day in the tutor's selector.
DO $$ DECLARE d text; anchor text:=$a$'session_id',session_id,'date',date,'status',status$a$; BEGIN
 d:=pg_get_functiondef('public.learning_workspace(uuid,text)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected learning workspace'; END IF;
 EXECUTE replace(d,anchor,anchor||$a$,'start_time',start_time,'ended',date+end_time<=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')$a$);
END $$;

-- Preserve the existing email outbox and monthly queue semantics.
DO $$ DECLARE d text; anchor text:='sr.month_year=p_month'; BEGIN
 d:=pg_get_functiondef('public.learning_month_queue(text)'::regprocedure);
 IF strpos(d,anchor)=0 THEN RAISE EXCEPTION 'Unexpected monthly queue'; END IF;
 EXECUTE replace(d,anchor,anchor||' AND sr.review_period=''month''');
END $$;

-- Parent summaries are independent of the history page and include any
-- corrections. No draft, attendance note, actor ID or private learning record.
CREATE FUNCTION csat_internal.parent_review_overview(sid uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 WITH local_day AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today),
 latest AS (
  SELECT DISTINCT ON (r.class_id) r.* FROM public.student_reviews r
  WHERE r.student_id=sid AND r.review_status='published' AND r.summary_done<>''
  ORDER BY r.class_id,r.month_year DESC,r.updated_at DESC,r.review_id
 ), recent AS (
  SELECT a.status FROM public.sessions s JOIN csat_internal.effective_attendance a USING(session_id),local_day
   WHERE a.student_id=sid AND s.status<>'cancelled' AND s.date BETWEEN today-13 AND today
 ) SELECT jsonb_build_object(
  'reviewSummaries',coalesce((SELECT jsonb_agg(jsonb_build_object(
    'review_id',r.review_id,'class_name',c.name,'month_year',r.month_year,'review_period',r.review_period,
    'period_start',r.period_start,'summary_done',r.summary_done,'summary_blocker',r.summary_blocker,'summary_next',r.summary_next,
    'corrections',coalesce((SELECT jsonb_agg(cc.message ORDER BY cc.created_at,cc.correction_id)
      FROM public.review_corrections cc WHERE cc.review_id=r.review_id),'[]'::jsonb)
   ) ORDER BY c.name,r.class_id) FROM latest r JOIN public.classes c USING(class_id)),'[]'::jsonb),
  'recentActivity',jsonb_build_object('start',today-13,'end',today,
   'attended',(SELECT count(*) FROM recent WHERE status='attended'),
   'absent',(SELECT count(*) FROM recent WHERE status='absent'),
   'published',(SELECT count(*) FROM public.student_reviews r WHERE r.student_id=sid AND r.review_status='published'
     AND (r.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN today-13 AND today))
 ) FROM local_day;
$$;
REVOKE ALL ON FUNCTION csat_internal.parent_review_overview(uuid) FROM PUBLIC,anon,authenticated,service_role;
DO $$ DECLARE d text; field text:=$a$'review_context',r.review_context,$a$; attach text:=$a$RETURN base||result;$a$; BEGIN
 d:=pg_get_functiondef('public.parent_learning_portal(text,uuid,text,integer)'::regprocedure);
 IF strpos(d,field)=0 OR strpos(d,attach)=0 THEN RAISE EXCEPTION 'Unexpected parent review model'; END IF;
 d:=replace(d,field,field||$a$'review_period',r.review_period,'period_start',r.period_start,
  'summary_done',r.summary_done,'summary_blocker',r.summary_blocker,'summary_next',r.summary_next,$a$);
 d:=replace(d,'SELECT r.month_year,r.review_id,jsonb_build_object','SELECT r.month_year,r.updated_at,r.review_id,jsonb_build_object');
 d:=replace(d,'ORDER BY r.month_year DESC,r.review_id','ORDER BY r.month_year DESC,r.updated_at DESC,r.review_id');
 d:=replace(d,'ORDER BY x.month_year DESC,x.review_id','ORDER BY x.month_year DESC,x.updated_at DESC,x.review_id');
 EXECUTE replace(d,attach,'RETURN base||result||csat_internal.parent_review_overview(sid);');
END $$;

INSERT INTO csat_internal.schema_migrations(version) VALUES('20261220_47');
NOTIFY pgrst,'reload schema';
COMMIT;
