BEGIN;
SET LOCAL lock_timeout='5s';

CREATE FUNCTION public.admin_program_catalog(p_code text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE catalog jsonb;
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Chỉ quản trị viên được xem danh mục.' USING ERRCODE='42501';
  END IF;
  catalog := csat_internal.course_catalog(p_code);
  IF catalog IS NULL THEN
    RAISE EXCEPTION 'Chương trình không có trong danh mục.' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object(
    'version', catalog->'version', 'modules', catalog->'modules',
    'lessons', (SELECT coalesce(jsonb_agg(jsonb_build_object(
      'module', item->'module', 'number', item->'number',
      'classwork', item->'classwork', 'homework', item->'homework'
    ) ORDER BY n), '[]'::jsonb)
    FROM jsonb_array_elements(catalog->'lessons') WITH ORDINALITY l(item,n))
  );
END $$;
REVOKE ALL ON FUNCTION public.admin_program_catalog(text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_program_catalog(text) TO authenticated;
INSERT INTO csat_internal.schema_migrations(version) VALUES ('20270117_91');
COMMIT;
