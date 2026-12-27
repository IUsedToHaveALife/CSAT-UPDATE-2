BEGIN;
CREATE FUNCTION public.admin_class_weeks(p_rooms uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Chỉ quản trị viên được xem lịch các lớp.' USING ERRCODE='42501';
  END IF;
  RETURN (SELECT coalesce(jsonb_object_agg(room, slots), '{}'::jsonb)
          FROM csat_internal.class_week WHERE room = ANY(p_rooms));
END $$;
REVOKE ALL ON FUNCTION public.admin_class_weeks(uuid[]) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_class_weeks(uuid[]) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES ('20270118_92');
COMMIT;
