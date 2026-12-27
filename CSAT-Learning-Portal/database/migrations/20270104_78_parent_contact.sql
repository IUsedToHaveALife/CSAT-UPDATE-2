BEGIN;
ALTER TABLE public.parent_accounts ADD COLUMN contact_link text;

-- Keep conflicting legacy values on the individual students until explicitly reconciled.
UPDATE public.parent_accounts p SET contact_link=c.link
FROM (SELECT parent_id,min(nullif(btrim(parent_link),'')) link
 FROM public.parent_student_links JOIN public.students USING(student_id)
 GROUP BY parent_id HAVING count(DISTINCT nullif(btrim(parent_link),''))=1) c
WHERE c.parent_id=p.parent_id;

CREATE FUNCTION csat_internal.family_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pid uuid; link text;
BEGIN
 IF TG_TABLE_NAME='parent_student_links' THEN
   pid:=NEW.parent_id;
   SELECT contact_link INTO link FROM public.parent_accounts WHERE parent_id=pid;
   IF link IS NOT NULL THEN
     UPDATE public.students SET parent_link=link,revision=revision+1
     WHERE student_id=NEW.student_id AND parent_link IS DISTINCT FROM link;
   ELSIF NOT EXISTS(SELECT FROM public.parent_student_links WHERE parent_id=pid AND student_id<>NEW.student_id) THEN
     SELECT nullif(btrim(parent_link),'') INTO link FROM public.students WHERE student_id=NEW.student_id;
     UPDATE public.parent_accounts SET contact_link=link WHERE parent_id=pid AND link IS NOT NULL;
   END IF;
 ELSE
   SELECT parent_id INTO pid FROM public.parent_student_links WHERE student_id=NEW.student_id;
   IF pid IS NULL THEN RETURN NEW; END IF;
   link:=nullif(btrim(NEW.parent_link),'');
   UPDATE public.parent_accounts SET contact_link=link,revision=revision+1
     WHERE parent_id=pid AND contact_link IS DISTINCT FROM link;
   IF FOUND THEN
     UPDATE public.students SET parent_link=link,revision=revision+1
       WHERE student_id IN (SELECT student_id FROM public.parent_student_links WHERE parent_id=pid)
       AND student_id<>NEW.student_id AND parent_link IS DISTINCT FROM link;
   END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION csat_internal.family_contact() FROM PUBLIC;
CREATE TRIGGER family_link_added AFTER INSERT ON public.parent_student_links
 FOR EACH ROW EXECUTE FUNCTION csat_internal.family_contact();
CREATE TRIGGER family_link_edited AFTER UPDATE OF parent_link ON public.students
 FOR EACH ROW WHEN (NEW.parent_number IS NOT NULL AND OLD.parent_link IS DISTINCT FROM NEW.parent_link)
 EXECUTE FUNCTION csat_internal.family_contact();

CREATE FUNCTION public.admin_save_family_contact(p_parent_id uuid,p_display_name text,p_phone text,p_students uuid[],
 p_active boolean,p_revision integer,p_reason text,p_link text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE pid uuid; link text:=nullif(btrim(p_link),'');
BEGIN
 PERFORM csat_internal.require_admin();
 IF length(link)>2000 OR link !~* '^https?://[^[:space:]]+$' THEN
   RAISE EXCEPTION 'Liên kết không hợp lệ.' USING ERRCODE='22023';
 END IF;
 pid:=public.admin_save_family(p_parent_id,p_display_name,p_phone,p_students,p_active,p_revision,p_reason);
 UPDATE public.parent_accounts SET contact_link=link WHERE parent_id=pid;
 UPDATE public.students SET parent_link=link,revision=revision+1
 WHERE student_id=ANY(p_students) AND parent_link IS DISTINCT FROM link;
 RETURN pid;
END $$;
REVOKE ALL ON FUNCTION public.admin_save_family_contact(uuid,text,text,uuid[],boolean,integer,text,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_save_family_contact(uuid,text,text,uuid[],boolean,integer,text,text) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270104_78');
NOTIFY pgrst,'reload schema';
COMMIT;
