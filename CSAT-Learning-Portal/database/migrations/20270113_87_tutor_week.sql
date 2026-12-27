BEGIN;
CREATE FUNCTION csat_internal.tutor_busy(person uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('weekday',s->'dayOfWeek',
   'start',s->'start_time','finish',s->'end_time')), '[]')
 FROM csat_internal.class_week w JOIN public.classes c ON c.class_id=w.room
 CROSS JOIN LATERAL jsonb_array_elements(w.slots) s
 WHERE c.status='active' AND csat_internal.tutor_on(w.room,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)=person
$$;
REVOKE ALL ON FUNCTION csat_internal.tutor_busy(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION csat_internal.tutor_templates() RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_agg(jsonb_build_object('weekday',d,'start',a,'finish',b))
 FROM generate_series(0,6) d CROSS JOIN (VALUES
 ('14:30','16:00'),('17:30','19:00'),('20:00','21:30'),('07:30','09:00'),('09:30','11:00')) t(a,b)
 WHERE d=0 OR a>='14:30'
$$;
REVOKE ALL ON FUNCTION csat_internal.tutor_templates() FROM PUBLIC,anon,authenticated,service_role;

-- An old empty list meant undeclared. From now on [] explicitly means unavailable.
UPDATE csat_internal.tutor_work SET revision=revision+1,
 body=CASE WHEN body->'slots'='[]' THEN body-'slots'
 ELSE jsonb_set(body,'{slots}',coalesce((
   SELECT jsonb_agg(t) FROM jsonb_array_elements(csat_internal.tutor_templates()) t
   WHERE EXISTS (SELECT FROM jsonb_array_elements(body->'slots') s
     WHERE s->'weekday'=t->'weekday' AND s->>'start'<=t->>'start' AND s->>'finish'>=t->>'finish')
 ),'[]')) END
WHERE body ? 'slots';

ALTER TABLE csat_internal.tutor_work ADD CONSTRAINT tutor_slots_are_templates
 CHECK (body->'slots' <@ csat_internal.tutor_templates());

CREATE OR REPLACE FUNCTION public.tutor_profile_detail(p_tutor_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('tutor_id',t.tutor_id,'name',t.name,'email',t.email,'phone',w.phone,
   'busy',csat_internal.tutor_busy(t.tutor_id),'work',coalesce(w.body,'{}'),'work_revision',coalesce(w.revision,0),
   'revision',coalesce(p.revision,0),'school',coalesce(p.school,''),'cohort',coalesce(p.cohort,''),
   'major',coalesce(p.major,''),'university',coalesce(p.university,''),'achievements',coalesce(p.achievements,''),
   'avatar_path',p.avatar_path)
 FROM public.tutors t LEFT JOIN csat_internal.tutor_work w ON w.tutor=t.tutor_id
 LEFT JOIN public.tutor_public_profiles p USING(tutor_id)
 WHERE t.tutor_id=p_tutor_id AND t.is_deleted IS NOT TRUE AND auth.uid() IS NOT NULL
 AND (public.is_admin() OR (t.auth_uid=auth.uid() AND t.status='active'))
$$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270113_87');
NOTIFY pgrst,'reload schema';
COMMIT;
