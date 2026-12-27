BEGIN;
-- Use the existing student and family writers in the same transaction.
CREATE FUNCTION csat_internal.save_student_choice(sid uuid, data jsonb, rev integer, tutor boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE choice jsonb:=data->'family'; mode text:=choice->>'mode';
 old_student public.students; existing public.parent_accounts; result jsonb;
 v_phone text; contact text; guardian text; reason text; ids uuid[];
BEGIN
 IF NOT tutor THEN PERFORM csat_internal.require_admin(); END IF;
 PERFORM pg_advisory_xact_lock(7100030);
 IF tutor AND sid IS NOT NULL THEN RAISE EXCEPTION 'Không thể sửa hồ sơ.' USING ERRCODE='42501'; END IF;
 IF sid IS NOT NULL THEN
   SELECT * INTO old_student FROM public.students WHERE student_id=sid FOR UPDATE;
   SELECT p.* INTO existing FROM public.parent_student_links l
    JOIN public.parent_accounts p USING(parent_id) WHERE l.student_id=sid;
   IF FOUND THEN
     IF choice IS NOT NULL THEN RAISE EXCEPTION 'Liên kết đã thay đổi. Tải lại hồ sơ.' USING ERRCODE='40001'; END IF;
     -- A phone-only import leaves the original student contact name empty.
     IF nullif(btrim(old_student.parent_name),'') IS NULL AND NOT (data ? 'parent_name') THEN
       data:=data||jsonb_build_object('parent_name',existing.display_name);
     END IF;
     RETURN csat_internal.save_student_profile(sid,data,rev);
   END IF;
   -- Editing another field must not turn a pending contact into a login.
   IF choice IS NULL AND NOT (data ?| ARRAY['parent_number','parent_name','parent_link']) THEN
     mode:=CASE WHEN old_student.parent_opt_out THEN 'none' ELSE 'later' END;
     choice:=jsonb_build_object('mode',mode);
   END IF;
 END IF;
 IF choice IS NULL THEN
   IF nullif(btrim(data->>'parent_number'),'') IS NOT NULL AND nullif(btrim(data->>'parent_name'),'') IS NULL THEN
     data:=data||jsonb_build_object('parent_name','Phụ huynh');
   END IF;
   RETURN csat_internal.save_student_profile(sid,data,rev);
 END IF;
 IF mode IS NULL OR mode NOT IN ('none','later','link') OR jsonb_typeof(choice)<>'object' THEN
   RAISE EXCEPTION 'Chọn cách liên kết phụ huynh.' USING ERRCODE='22023';
 END IF;
 data:=(data-'family')||jsonb_build_object('parent_number',NULL,'parent_name',NULL,'parent_link',NULL);
 IF mode='link' THEN
   v_phone:=csat_internal.parent_phone_domestic(choice->>'phone');
   guardian:=coalesce(nullif(btrim(choice->>'name'),''),'Phụ huynh');
   contact:=nullif(btrim(choice->>'link'),'');
   reason:=nullif(btrim(choice->>'reason'),'');
   IF v_phone IS NULL OR length(guardian)>150 OR length(contact)>2000 OR contact !~* '^https?://[^[:space:]]+$'
      OR (NOT tutor AND (reason IS NULL OR length(reason)>300)) THEN
     RAISE EXCEPTION 'Kiểm tra số điện thoại, liên kết và căn cứ xác minh.' USING ERRCODE='22023';
   END IF;
   SELECT * INTO existing FROM public.parent_accounts WHERE parent_accounts.phone=v_phone FOR UPDATE;
   IF tutor THEN
     IF choice ? 'parentId' OR choice ? 'revision' THEN RAISE EXCEPTION 'Không có quyền chọn gia đình.' USING ERRCODE='42501'; END IF;
     IF existing.parent_id IS NULL THEN
       data:=data||jsonb_build_object('parent_number',v_phone,'parent_name',guardian,'parent_link',contact);
     END IF;
   ELSIF existing.parent_id IS DISTINCT FROM (choice->>'parentId')::uuid OR
     (existing.parent_id IS NOT NULL AND (NOT existing.active OR existing.revision IS DISTINCT FROM (choice->>'revision')::integer)) THEN
     RAISE EXCEPTION 'Hồ sơ phụ huynh đã thay đổi hoặc đang khóa. Kiểm tra lại số điện thoại.' USING ERRCODE='40001';
   END IF;
 END IF;
 result:=csat_internal.save_student_profile(sid,data,rev);
 sid:=(result->>'student_id')::uuid;
 IF mode<>'link' THEN
   UPDATE public.students SET parent_opt_out=(mode='none'),parent_name=old_student.parent_name,
     parent_number=old_student.parent_number,parent_link=old_student.parent_link WHERE student_id=sid;
 ELSIF tutor THEN
   -- A tutor may submit a contact, but cannot grant access to an existing family.
   IF existing.parent_id IS NOT NULL THEN
     UPDATE public.students SET parent_number=v_phone,parent_name=guardian,parent_link=contact WHERE student_id=sid;
   END IF;
 ELSE
   UPDATE public.students SET parent_opt_out=false WHERE student_id=sid AND parent_opt_out;
   IF existing.parent_id IS NULL THEN
     PERFORM public.admin_save_family_contact(NULL,guardian,v_phone,ARRAY[sid],true,NULL,reason,contact);
   ELSE
     SELECT ARRAY(SELECT student_id FROM public.parent_student_links WHERE parent_id=existing.parent_id) INTO ids;
     PERFORM public.admin_save_family(existing.parent_id,existing.display_name,v_phone,ids||sid,true,existing.revision,reason);
   END IF;
 END IF;
 RETURN (SELECT to_jsonb(s) FROM public.students s WHERE s.student_id=sid);
END $$;
REVOKE ALL ON FUNCTION csat_internal.save_student_choice(uuid,jsonb,integer,boolean) FROM PUBLIC,anon,authenticated,service_role;

DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.admin_save_student(uuid,jsonb,integer)'::regprocedure);
 IF strpos(d,'csat_internal.save_student_profile(p_student_id,p_data,p_revision)')=0 THEN RAISE EXCEPTION 'Unexpected admin writer'; END IF;
 EXECUTE replace(d,'csat_internal.save_student_profile(p_student_id,p_data,p_revision)',
                   'csat_internal.save_student_choice(p_student_id,p_data,p_revision,false)');
 d:=pg_get_functiondef('public.tutor_create_class_student(uuid,jsonb,numeric,uuid)'::regprocedure);
 IF strpos(d,'csat_internal.save_student_profile(NULL,p_data,NULL)')=0 OR strpos(d,$q$'parent_name','notes'$q$)=0 THEN
   RAISE EXCEPTION 'Unexpected tutor writer';
 END IF;
 d:=replace(d,$q$'parent_name','notes'$q$,$q$'parent_name','notes','family'$q$);
 EXECUTE replace(d,'csat_internal.save_student_profile(NULL,p_data,NULL)',
                   'csat_internal.save_student_choice(NULL,p_data,NULL,true)');
 d:=pg_get_functiondef('public.student_detail(uuid)'::regprocedure);
 IF strpos(d,$q$'parent_name',s.parent_name$q$)=0 THEN RAISE EXCEPTION 'Unexpected student detail'; END IF;
 EXECUTE replace(d,$q$'parent_name',s.parent_name$q$,
    $q$'parent_name',s.parent_name,'parent_opt_out',s.parent_opt_out,
    'parent_linked',EXISTS(SELECT FROM public.parent_student_links l WHERE l.student_id=s.student_id)$q$);

 -- Use a display fallback without overwriting imported student contact fields.
 d:=pg_get_functiondef('public.admin_import_parent_contacts(jsonb)'::regprocedure);
 IF strpos(d,$q$OR length(trim(coalesce(s.parent_name,'')))=0 THEN$q$)=0 OR strpos(d,'VALUES(trim(s.parent_name),normalized')=0 THEN
   RAISE EXCEPTION 'Unexpected contact import';
 END IF;
 d:=replace(d,$q$OR length(trim(coalesce(s.parent_name,'')))=0 THEN$q$,'THEN');
 d:=replace(d,'Thiếu tên hoặc số không hợp lệ.','Số điện thoại không hợp lệ.');
 EXECUTE replace(d,'trim(s.parent_name)',$q$coalesce(nullif(trim(s.parent_name),''),'Phụ huynh')$q$);

 -- Another pending child must not put already verified siblings into review.
 d:=pg_get_functiondef('public.parent_contact_candidates()'::regprocedure);
 IF strpos(d,'CASE WHEN e.phone IS NULL')=0 OR strpos(d,'WHEN EXISTS(SELECT 1 FROM eligible x')=0 THEN
   RAISE EXCEPTION 'Unexpected candidate query';
 END IF;
 d:=replace(d,$q$ OR length(btrim(coalesce(e.parent_name,'')))=0$q$,'');
 d:=replace(d,'WHEN EXISTS(SELECT 1 FROM eligible x',
   'WHEN NOT EXISTS(SELECT FROM public.parent_student_links l WHERE l.student_id=e.student_id AND l.parent_id=p.parent_id)
    AND EXISTS(SELECT 1 FROM eligible x');
 EXECUTE replace(d,'btrim(e.parent_name)',$q$coalesce(nullif(btrim(e.parent_name),''),'Phụ huynh')$q$);
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270106_80');
NOTIFY pgrst,'reload schema';
COMMIT;
