BEGIN;
CREATE TABLE csat_internal.class_week (
 room uuid PRIMARY KEY REFERENCES public.classes(class_id) ON DELETE CASCADE,
 slots jsonb NOT NULL, revision integer NOT NULL
);
REVOKE ALL ON csat_internal.class_week FROM PUBLIC,anon,authenticated,service_role;

-- NULL input reads. An empty array records an explicit choice of no weekly schedule.
CREATE FUNCTION public.class_week(p_room uuid,p_revision integer,p_slots jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE saved csat_internal.class_week; item jsonb; ordered jsonb; last_day text; last_end text;
BEGIN
 PERFORM FROM public.classes c WHERE c.class_id=p_room AND c.status='active'
   AND (public.is_admin() OR public.current_tutor_id()=csat_internal.tutor_on(p_room,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
   FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Không có quyền với lớp này.' USING ERRCODE='42501'; END IF;
 SELECT * INTO saved FROM csat_internal.class_week WHERE room=p_room;
 IF p_slots IS NOT NULL THEN
   IF p_revision IS DISTINCT FROM coalesce(saved.revision,0) THEN
     RAISE EXCEPTION 'Lịch đã thay đổi. Hãy tải lại trang.' USING ERRCODE='40001';
   END IF;
   IF jsonb_typeof(p_slots)<>'array' THEN RAISE EXCEPTION 'Lịch không hợp lệ.' USING ERRCODE='22023'; END IF;
   IF jsonb_array_length(p_slots)>21 THEN RAISE EXCEPTION 'Tối đa 21 khung giờ.' USING ERRCODE='22023'; END IF;
   ordered:='[]';
   FOR item IN SELECT x FROM jsonb_array_elements(p_slots) x ORDER BY nullif(x->>'dayOfWeek','0'),x->>'start_time' LOOP
     IF (jsonb_typeof(item)='object' AND jsonb_typeof(item->'dayOfWeek')='number'
       AND item->>'dayOfWeek' ~ '^[0-6]$'
       AND item->>'start_time' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       AND item->>'end_time' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       AND item->>'start_time'<item->>'end_time') IS NOT TRUE THEN
       RAISE EXCEPTION 'Kiểm tra lại thứ và giờ bắt đầu, kết thúc.' USING ERRCODE='22023';
     END IF;
     IF item-ARRAY['dayOfWeek','start_time','end_time'] <> '{}' THEN RAISE EXCEPTION 'Lịch không hợp lệ.' USING ERRCODE='22023'; END IF;
     IF last_day=item->>'dayOfWeek' AND last_end>item->>'start_time' THEN
       RAISE EXCEPTION 'Các khung giờ trong lớp bị trùng.' USING ERRCODE='22023';
     END IF;
     last_day:=item->>'dayOfWeek'; last_end:=item->>'end_time'; ordered:=ordered||item;
   END LOOP;
   INSERT INTO csat_internal.class_week VALUES(p_room,ordered,p_revision+1)
   ON CONFLICT(room) DO UPDATE SET slots=excluded.slots,revision=excluded.revision RETURNING * INTO saved;
 END IF;
 RETURN jsonb_build_object('revision',coalesce(saved.revision,0),'slots',saved.slots);
END $$;
REVOKE ALL ON FUNCTION public.class_week(uuid,integer,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.class_week(uuid,integer,jsonb) TO authenticated;

-- Keep the existing family authorization and selected room projection.
DO $$
DECLARE src text:=pg_get_functiondef('public.parent_class_portal(uuid,uuid,text,integer)'::regprocedure);
BEGIN
 IF strpos(src,'''roomId'',selected')=0 THEN RAISE EXCEPTION 'Missing parent room projection'; END IF;
 EXECUTE replace(src,'''roomId'',selected','''roomId'',selected,''fixedWeek'',(SELECT slots FROM csat_internal.class_week WHERE room=selected)');
END $$;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20270112_86');
NOTIFY pgrst,'reload schema';
COMMIT;
