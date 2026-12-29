-- Shared hub only. Apply to og_bot before publishing, or nobody can save their age.
-- Two tabs sending different birthdays at the same moment: the row lock makes the second wait, see the
-- first answer and get 'locked'. What counts as a saved record matches bandOf() in src/lib/age-mode.ts.
BEGIN;
CREATE OR REPLACE FUNCTION og_bot.save_age_once(p_user uuid, p_record jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $$
DECLARE
  meta jsonb;
  saved jsonb;
BEGIN
  IF p_record IS DISTINCT FROM '{"adult": true}'::jsonb AND NOT coalesce(
       p_record ->> 'm13' ~ '^\d{4}-\d{2}$' AND p_record ->> 'm18' ~ '^\d{4}-\d{2}$'
       AND p_record - 'm13' - 'm18' = '{}'::jsonb, false) THEN
    RAISE EXCEPTION 'bad age record';
  END IF;

  SELECT coalesce(raw_app_meta_data, '{}'::jsonb) INTO meta
  FROM auth.users WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'no such member'; END IF;

  saved := meta -> 'og_age';
  IF coalesce(saved -> 'adult' = 'true'::jsonb, false) OR coalesce(
       saved ->> 'm13' ~ '^\d{4}-\d{2}$' AND saved ->> 'm18' ~ '^\d{4}-\d{2}$', false) THEN
    RETURN 'locked';
  END IF;

  UPDATE auth.users
  SET raw_app_meta_data = meta || jsonb_build_object('og_age', p_record), updated_at = now()
  WHERE id = p_user;
  RETURN 'saved';
END;
$$;
REVOKE ALL ON FUNCTION og_bot.save_age_once(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION og_bot.save_age_once(uuid, jsonb) TO service_role;
COMMIT;
