BEGIN;
-- Keep the existing family portal and ledger intact. Derive private, class-filtered
-- projections from the installed versions, including published corrections.
DO $$
DECLARE d text; pair text[];
BEGIN
 d:=pg_get_functiondef('public.parent_learning_portal(text,uuid,text,integer)'::regprocedure);
 FOREACH pair SLICE 1 IN ARRAY ARRAY[
   ['public.parent_learning_portal(p_token_hash','csat_internal.class_learning(selected uuid, p_token_hash'],
   ['WHERE r.kind=''class'' AND r.published','WHERE r.class_id=selected AND r.kind=''class'' AND r.published'],
   ['WHERE r.published IS NOT NULL AND (r.kind','WHERE r.class_id=selected AND r.published IS NOT NULL AND (r.kind'],
   ['WHERE s.date>=d','WHERE s.class_id=selected AND s.date>=d'],
   ['WHERE p.student_id=sid','WHERE p.class_id=selected AND p.student_id=sid'],
   ['WHERE s.billing_period IS NULL','WHERE s.class_id=selected AND s.billing_period IS NULL'],
   ['WHERE cs.student_id=sid AND cs.status','WHERE cs.class_id=selected AND cs.student_id=sid AND cs.status'],
   ['WHERE student_id=sid AND review_status','WHERE class_id=selected AND student_id=sid AND review_status'],
   ['WHERE r.student_id=sid AND r.review_status','WHERE r.class_id=selected AND r.student_id=sid AND r.review_status'],
   ['RETURN base||result||csat_internal.parent_review_overview(sid);','RETURN base||result;']
 ] LOOP
   IF strpos(d,pair[1])=0 THEN RAISE EXCEPTION 'Missing portal clause %',pair[1]; END IF;
   d:=replace(d,pair[1],pair[2]);
 END LOOP;
 EXECUTE d;
 d:=pg_get_functiondef('public.parent_tuition(uuid)'::regprocedure);
 FOREACH pair SLICE 1 IN ARRAY ARRAY[
   ['public.parent_tuition(p_student','csat_internal.class_tuition(selected uuid, p_student'],
   ['WHERE i.student_id=p_student','WHERE b.class_id=selected AND i.student_id=p_student'],
   ['WHERE p.student_id=p_student','WHERE p.class_id=selected AND p.student_id=p_student'],
   ['WHERE s.billing_period IS NULL','WHERE s.class_id=selected AND s.billing_period IS NULL']
 ] LOOP
   IF strpos(d,pair[1])=0 THEN RAISE EXCEPTION 'Missing tuition clause %',pair[1]; END IF;
   d:=replace(d,pair[1],pair[2]);
 END LOOP;
 EXECUTE d;
END $$;
REVOKE ALL ON FUNCTION csat_internal.class_learning(uuid,text,uuid,text,integer),csat_internal.class_tuition(uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.parent_class_portal(p_student uuid,p_room uuid,p_month text,p_page integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE selected uuid; months text[]; upcoming jsonb; choices jsonb; chosen text;
BEGIN
 IF csat_internal.family_access(p_student)->>'state' IS DISTINCT FROM 'active' THEN
   RAISE EXCEPTION 'Không có quyền xem hồ sơ.' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_agg(jsonb_build_object('id',c.class_id,'name',c.name,'code',c.program_code)
   ORDER BY c.name,c.class_id) INTO choices
 FROM public.class_students_current r JOIN public.classes c USING(class_id)
 WHERE r.student_id=p_student AND r.status='active' AND c.status='active';
 IF choices IS NULL THEN RETURN public.parent_portal(p_student,p_month,p_page); END IF;
 selected:=coalesce(p_room,(choices->0->>'id')::uuid);
 IF NOT choices @> jsonb_build_array(jsonb_build_object('id',selected)) THEN
   RAISE EXCEPTION 'Lớp không thuộc hồ sơ.' USING ERRCODE='42501';
 END IF;
 SELECT ARRAY(SELECT DISTINCT to_char(s.date,'YYYY-MM') ym FROM public.sessions s
   WHERE s.class_id=selected AND s.status<>'cancelled'
    AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)
   ORDER BY ym DESC) INTO months;
 chosen:=CASE WHEN p_month=ANY(months) THEN p_month ELSE
   coalesce((SELECT m FROM unnest(months) m WHERE m<=to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM') ORDER BY m DESC LIMIT 1),
     months[cardinality(months)]) END;
 SELECT jsonb_build_object('class_name',c.name,'date',s.date,'start_time',s.start_time,'title',lr.published->>'title')
 INTO upcoming FROM public.sessions s JOIN public.classes c USING(class_id)
 LEFT JOIN public.learning_records lr ON lr.session_id=s.session_id AND lr.kind='session'
 WHERE s.class_id=selected AND s.status='scheduled' AND (s.date+s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh'>now()
  AND EXISTS(SELECT FROM csat_internal.session_roster(s.session_id) r WHERE r.student_id=p_student)
 ORDER BY s.date,s.start_time,s.session_id LIMIT 1;
 RETURN csat_internal.class_learning(selected,NULL,p_student,chosen,p_page)
   ||jsonb_build_object('roomId',selected,'roomOptions',choices,'studyMonths',months,'upcoming',upcoming,
      'tuition',csat_internal.class_tuition(selected,p_student));
END $$;
REVOKE ALL ON FUNCTION public.parent_class_portal(uuid,uuid,text,integer) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_class_portal(uuid,uuid,text,integer) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261231_74');
NOTIFY pgrst,'reload schema';
COMMIT;
