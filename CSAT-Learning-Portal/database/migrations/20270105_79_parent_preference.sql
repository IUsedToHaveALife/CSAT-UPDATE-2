BEGIN;
ALTER TABLE public.students ADD COLUMN parent_opt_out boolean NOT NULL DEFAULT false;

CREATE FUNCTION public.admin_parent_preference(p_student uuid,p_revision integer,p_skip boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM csat_internal.require_admin();
 PERFORM pg_advisory_xact_lock(7100030);
 UPDATE public.students SET parent_opt_out=p_skip,revision=revision+1
 WHERE student_id=p_student AND revision=p_revision AND is_deleted IS NOT TRUE
 AND NOT EXISTS(SELECT FROM public.parent_student_links WHERE student_id=p_student);
 IF NOT FOUND THEN RAISE EXCEPTION 'Hồ sơ đã thay đổi.' USING ERRCODE='40001'; END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.admin_parent_preference(uuid,integer,boolean) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_parent_preference(uuid,integer,boolean) TO authenticated;

CREATE FUNCTION csat_internal.check_parent_preference() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF (SELECT parent_opt_out FROM public.students WHERE student_id=NEW.student_id FOR UPDATE) THEN
   RAISE EXCEPTION 'Học sinh không có nhu cầu liên kết.' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.check_parent_preference() FROM PUBLIC;
CREATE TRIGGER parent_preference BEFORE INSERT OR UPDATE OF student_id ON public.parent_student_links
FOR EACH ROW EXECUTE FUNCTION csat_internal.check_parent_preference();

DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.parent_contact_candidates()'::regprocedure);
 IF strpos(d,'WHERE s.is_deleted IS NOT TRUE')=0 THEN RAISE EXCEPTION 'Unexpected candidate query'; END IF;
 EXECUTE replace(d,'WHERE s.is_deleted IS NOT TRUE','WHERE NOT s.parent_opt_out AND s.is_deleted IS NOT TRUE');
 d:=pg_get_functiondef('csat_internal.save_student_profile(uuid,jsonb,integer)'::regprocedure);
 IF strpos(d,'IF v_phone IS NOT NULL THEN')=0 THEN RAISE EXCEPTION 'Unexpected student writer'; END IF;
 EXECUTE replace(d,'IF v_phone IS NOT NULL THEN','IF v_phone IS NOT NULL AND NOT coalesce(s.parent_opt_out,false) THEN');
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270105_79');
NOTIFY pgrst,'reload schema';
COMMIT;
