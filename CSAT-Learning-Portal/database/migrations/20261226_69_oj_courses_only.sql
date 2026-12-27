BEGIN;
-- Preserve historical publications. Neither opening nor advancing a course publishes a Portal textbook.
DO $$
DECLARE d text; i int; j int;
BEGIN
 d:=pg_get_functiondef('public.create_class_with_learning(jsonb,uuid)'::regprocedure);
 i:=strpos(d,' -- Keep the original'); j:=strpos(d,' cid:=');
 IF i=0 OR j<=i THEN RAISE EXCEPTION 'Unexpected creator'; END IF;
 d:=replace(d,'UPDATE public.class_program_history SET new_code=code WHERE class_id=cid AND revision=1;',
  $history$INSERT INTO public.class_program_history(class_id,new_code,revision,reason,actor_id)
   VALUES(cid,code,1,'Mở lớp',auth.uid());$history$);
 EXECUTE left(d,i-1)||$fragment$
 result:=csat_internal.manage_class_core('create',NULL,p_data,p_request_id);
$fragment$||substr(d,j);
 d:=pg_get_functiondef('public.class_course(uuid,jsonb)'::regprocedure);
 d:=replace(d,chr(13),''); i:=strpos(d,'     SELECT * INTO old_plan'); j:=strpos(d,'    END IF;'||chr(10)||'    refs:=ARRAY(SELECT jsonb_array_elements_text(cat');
 IF i=0 OR j<=i THEN RAISE EXCEPTION 'Unexpected course rollover'; END IF;
 EXECUTE replace(left(d,i-1)||substr(d,j),'plan jsonb; old_plan public.learning_records; prog text; tid uuid;','');
 d:=pg_get_functiondef('public.save_learning_record(uuid,text,uuid,uuid,integer,jsonb,boolean)'::regprocedure);
 IF strpos(d,' IF p_kind NOT IN')=0 THEN RAISE EXCEPTION 'Unexpected lesson writer'; END IF;
 EXECUTE replace(d,' IF p_kind NOT IN',$guard$
 IF p_kind='class' AND public.is_admin() IS TRUE THEN
  RAISE EXCEPTION 'Soạn contest mẫu trên CSATOJ.' USING ERRCODE='22023';
 END IF;
 IF p_kind NOT IN$guard$);
 d:=pg_get_functiondef('public.admin_learning_settings(text,jsonb)'::regprocedure);
 IF strpos(d,'IF p_action=''default'' THEN')=0 THEN RAISE EXCEPTION 'Unexpected settings'; END IF;
 i:=strpos(d,'IF p_action=''default'' THEN'); j:=strpos(d,'ELSIF p_action=''profile'' THEN');
 IF j<=i THEN RAISE EXCEPTION 'Unexpected settings branch'; END IF;
 EXECUTE left(d,i-1)||substr(d,j+3);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_create_learning_template(text,text,text,jsonb) FROM anon,authenticated,service_role,PUBLIC;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261226_69');
NOTIFY pgrst,'reload schema';
COMMIT;
