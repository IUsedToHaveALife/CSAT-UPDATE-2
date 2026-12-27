BEGIN;

-- A retry from an older editor must never hide an already published review.
CREATE FUNCTION csat_internal.keep_review_published() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Review already published.' USING ERRCODE = '40001';
END $$;
REVOKE ALL ON FUNCTION csat_internal.keep_review_published() FROM PUBLIC;
CREATE TRIGGER keep_review_published BEFORE UPDATE ON public.student_reviews
FOR EACH ROW WHEN (OLD.review_status = 'published' AND NEW.review_status IS DISTINCT FROM 'published')
EXECUTE FUNCTION csat_internal.keep_review_published();

INSERT INTO csat_internal.schema_migrations(version) VALUES ('20270116_90');
COMMIT;
