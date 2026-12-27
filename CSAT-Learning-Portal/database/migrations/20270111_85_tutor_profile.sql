BEGIN;
ALTER TABLE public.tutor_public_profiles
 DROP CONSTRAINT tutor_public_profiles_achievements_check,
 ADD COLUMN school text NOT NULL DEFAULT '' CHECK(length(school)<=300),
 ADD COLUMN cohort text NOT NULL DEFAULT '' CHECK(cohort='' OR
   (cohort ~ '^[1-2][0-9]{3}-[1-2][0-9]{3}$' AND left(cohort,4)<right(cohort,4) AND school<>'')),
 ADD CHECK(length(achievements)<=4001);
UPDATE public.tutor_public_profiles p SET
 school=CASE WHEN background LIKE 'THPT %' THEN background ELSE '' END,
 achievements=coalesce((SELECT string_agg(line,E'\n' ORDER BY pos) FROM
   (SELECT btrim(v) line,min(i) pos FROM unnest(string_to_array(p.achievements||E'\n'||p.certificates,E'\n'))
   WITH ORDINALITY a(v,i) WHERE btrim(v)<>'' GROUP BY btrim(v)) lines),'');
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.tutor_public_profiles WHERE background NOT IN ('','Cựu học sinh chuyên Tin trường THPT Chuyên Phan Bội Châu') AND school='') THEN
  RAISE EXCEPTION 'Cần đối soát thông tin trường THPT trước khi chuyển hồ sơ.';
 END IF;
END $$;
ALTER TABLE public.tutor_public_profiles DROP COLUMN background, DROP COLUMN introduction, DROP COLUMN certificates;

-- Both family views already enforce enrollment and the latter also restricts the selected class.
DO $$ DECLARE f regprocedure; d text; BEGIN
 FOREACH f IN ARRAY ARRAY['public.parent_learning_portal(text,uuid,text,integer)'::regprocedure,
 'csat_internal.class_learning(uuid,text,uuid,text,integer)'::regprocedure] LOOP
  d:=pg_get_functiondef(f);
  d:=replace(d,$a$'introduction',p.introduction,$a$,'');
  d:=replace(d,$a$'background',CASE WHEN t.tutor_id IS NOT NULL THEN coalesce(p.background,'Cựu học sinh chuyên Tin trường THPT Chuyên Phan Bội Châu') END$a$,
    $a$'school',p.school,'cohort',p.cohort$a$);
  d:=replace(d,$a$,'certificates',p.certificates$a$,'');
  IF d NOT LIKE '%p.cohort%' OR d ~ 'p\.(introduction|certificates|background)' THEN RAISE EXCEPTION 'Unexpected family profile'; END IF;
  EXECUTE d;
 END LOOP;
END $$;

CREATE TABLE csat_internal.tutor_work(
 tutor uuid PRIMARY KEY REFERENCES public.tutors(tutor_id) ON DELETE CASCADE,
 phone text NOT NULL DEFAULT '' CHECK(length(phone)<=400),
 body jsonb NOT NULL DEFAULT '{}', revision integer NOT NULL DEFAULT 0,
 updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON csat_internal.tutor_work FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION csat_internal.validate_tutor_work(w jsonb) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s jsonb; seen jsonb:='[]';
BEGIN
 IF jsonb_typeof(w) IS DISTINCT FROM 'object' OR w-ARRAY['skills','programs','accepting','slots']<>'{}' OR
    jsonb_typeof(w->'skills') IS DISTINCT FROM 'string' OR jsonb_typeof(w->'programs') IS DISTINCT FROM 'string' OR
    NOT string_to_array(w->>'skills',', ') <@ ARRAY['C++','Python','Scratch'] OR
    NOT string_to_array(w->>'programs',', ') <@ ARRAY['Tỉnh','Dự tuyển','Quốc gia'] OR
    (SELECT count(*)<>count(distinct x) FROM unnest(string_to_array(w->>'skills',', ')) x) OR
    (SELECT count(*)<>count(distinct x) FROM unnest(string_to_array(w->>'programs',', ')) x) OR
    (w?'accepting' AND jsonb_typeof(w->'accepting') NOT IN ('boolean','null')) OR
    jsonb_typeof(w->'slots') IS DISTINCT FROM 'array' OR jsonb_array_length(w->'slots')>32 THEN
   RAISE EXCEPTION 'Kiểm tra ngôn ngữ, mức dạy và lịch rảnh.' USING ERRCODE='22023';
 END IF;
 FOR s IN SELECT value FROM jsonb_array_elements(w->'slots') LOOP
  IF jsonb_typeof(s) IS DISTINCT FROM 'object' OR s-ARRAY['weekday','start','finish']<>'{}' OR
    NOT (s ?& ARRAY['weekday','start','finish']) OR jsonb_typeof(s->'weekday') IS DISTINCT FROM 'number' OR
    s->>'weekday' !~ '^[0-6]$' OR coalesce(s->>'start','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR
    coalesce(s->>'finish','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR s->>'start'>=s->>'finish' OR
    EXISTS(SELECT FROM jsonb_array_elements(seen) x WHERE x->'weekday'=s->'weekday' AND
      x->>'start'<s->>'finish' AND x->>'finish'>s->>'start') THEN
   RAISE EXCEPTION 'Khung giờ không hợp lệ hoặc bị trùng.' USING ERRCODE='22023';
  END IF;
  seen:=seen||s;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION csat_internal.validate_tutor_work(jsonb) FROM PUBLIC,anon,authenticated,service_role;

DO $$ DECLARE r record; w jsonb; BEGIN
 IF to_regclass('csat_internal.teacher_cards') IS NOT NULL THEN
  FOR r IN SELECT * FROM csat_internal.teacher_cards LOOP
   w:=jsonb_build_object('skills',coalesce(r.body->>'skills',''),'programs',
     concat_ws(', ',nullif(r.body->>'programs',''),nullif(r.body->>'level','')),
     'accepting',r.body->'accepting','slots',coalesce(r.body->'slots','[]'));
   PERFORM csat_internal.validate_tutor_work(w);
   INSERT INTO csat_internal.tutor_work(tutor,phone,body,revision) VALUES(r.tutor,coalesce(r.body->>'phone',''),w,1);
  END LOOP;
  DROP TABLE csat_internal.teacher_cards;
 END IF;
END $$;

CREATE TRIGGER tutor_work_audit AFTER INSERT OR UPDATE OR DELETE ON csat_internal.tutor_work
 FOR EACH ROW EXECUTE FUNCTION csat_internal.audit_business_write('tutor');

CREATE FUNCTION public.tutor_profile_detail(p_tutor_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('tutor_id',t.tutor_id,'name',t.name,'email',t.email,'phone',w.phone,
   'work',coalesce(w.body,'{}'),'work_revision',coalesce(w.revision,0),
   'revision',coalesce(p.revision,0),'school',coalesce(p.school,''),'cohort',coalesce(p.cohort,''),
   'major',coalesce(p.major,''),'university',coalesce(p.university,''),'achievements',coalesce(p.achievements,''),
   'avatar_path',p.avatar_path)
 FROM public.tutors t LEFT JOIN csat_internal.tutor_work w ON w.tutor=t.tutor_id
 LEFT JOIN public.tutor_public_profiles p USING(tutor_id)
 WHERE t.tutor_id=p_tutor_id AND t.is_deleted IS NOT TRUE AND auth.uid() IS NOT NULL
 AND (public.is_admin() OR (t.auth_uid=auth.uid() AND t.status='active'))
$$;
REVOKE ALL ON FUNCTION public.tutor_profile_detail(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.tutor_profile_detail(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.save_tutor_profile(p_tutor_id uuid,p_revision integer,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t public.tutors%ROWTYPE; p public.tutor_public_profiles%ROWTYPE; isadmin boolean; newpath text; oldpath text;
BEGIN
 isadmin:=coalesce(public.is_admin(),false);
 SELECT * INTO t FROM public.tutors WHERE tutor_id=p_tutor_id FOR UPDATE;
 IF auth.uid() IS NULL OR t.tutor_id IS NULL OR t.is_deleted IS TRUE OR
   (NOT isadmin AND (t.auth_uid IS DISTINCT FROM auth.uid() OR t.status IS DISTINCT FROM 'active')) THEN
  RAISE EXCEPTION 'Không có quyền chỉnh sửa hồ sơ gia sư.' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR p_revision IS NULL OR p_revision<0 THEN
  RAISE EXCEPTION 'Dữ liệu hồ sơ không hợp lệ.' USING ERRCODE='22023'; END IF;
 IF p_data?'work' THEN
  PERFORM csat_internal.validate_tutor_work(p_data->'work');
  INSERT INTO csat_internal.tutor_work(tutor) VALUES(p_tutor_id) ON CONFLICT DO NOTHING;
  UPDATE csat_internal.tutor_work SET body=p_data->'work',revision=revision+1,updated_by=auth.uid(),updated_at=now()
   WHERE tutor=p_tutor_id AND to_jsonb(revision)=p_data->'work_revision';
  IF NOT FOUND THEN RAISE EXCEPTION 'Thông tin phân công đã thay đổi. Tải lại để đối chiếu.' USING ERRCODE='40001'; END IF;
  p_data:=p_data-'work'-'work_revision';
  IF p_data='{}' THEN RETURN public.tutor_profile_detail(p_tutor_id); END IF;
 END IF;
 IF p_data-ARRAY['school','cohort','major','university','achievements','avatar_action','avatar_path']<>'{}' OR
  EXISTS(SELECT FROM jsonb_each(p_data) e WHERE jsonb_typeof(e.value)<>'string') OR
  NOT (p_data ?& ARRAY['school','cohort','major','university','achievements','avatar_action']) OR
  p_data->>'avatar_action' NOT IN ('keep','replace','remove') THEN
  RAISE EXCEPTION 'Dữ liệu hồ sơ không hợp lệ.' USING ERRCODE='22023'; END IF;
 SELECT * INTO p FROM public.tutor_public_profiles WHERE tutor_id=p_tutor_id FOR UPDATE;
 IF coalesce(p.revision,0)<>p_revision THEN RAISE EXCEPTION 'Hồ sơ đã được cập nhật ở phiên khác. Tải lại để đối chiếu.' USING ERRCODE='40001'; END IF;
 oldpath:=p.avatar_path; newpath:=oldpath;
 IF p_data->>'avatar_action'='replace' THEN
  newpath:=p_data->>'avatar_path';
  PERFORM 1 FROM public.tutor_avatar_assets WHERE path=newpath AND tutor_id=p_tutor_id AND state='ready' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ảnh chưa sẵn sàng hoặc không thuộc gia sư.' USING ERRCODE='22023'; END IF;
 ELSIF p_data->>'avatar_action'='remove' THEN newpath:=NULL;
 END IF;
 INSERT INTO public.tutor_public_profiles(tutor_id,school,cohort,major,university,achievements,avatar_path,revision)
 VALUES(p_tutor_id,btrim(p_data->>'school'),p_data->>'cohort',
  btrim(p_data->>'major'),btrim(p_data->>'university'),btrim(p_data->>'achievements'),newpath,1)
 ON CONFLICT(tutor_id) DO UPDATE SET school=excluded.school,cohort=excluded.cohort,major=excluded.major,
  university=excluded.university,achievements=excluded.achievements,avatar_path=excluded.avatar_path,
  revision=tutor_public_profiles.revision+1,updated_at=now() RETURNING * INTO p;
 IF oldpath IS DISTINCT FROM newpath THEN
  UPDATE public.tutor_avatar_assets SET state='retired' WHERE path=oldpath;
  UPDATE public.tutor_avatar_assets SET state='attached' WHERE path=newpath;
 END IF;
 RETURN public.tutor_profile_detail(p_tutor_id)||jsonb_build_object('previous_avatar_path',oldpath);
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270111_85');
NOTIFY pgrst,'reload schema';
COMMIT;
