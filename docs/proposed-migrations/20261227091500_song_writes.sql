-- CODEX-1. OWNER REVIEW ONLY. Keep outside automatic migration discovery.
-- First move MusicDesk unlocking to a staff-authorized server operation.
-- Target public on Lovable. Review the schema separately for the hub.
BEGIN;

-- Table grants override column restrictions. Clear both kinds of grants,
-- including any historical column-specific grants, without disturbing reads.
REVOKE INSERT, UPDATE ON TABLE public.songs FROM PUBLIC, anon, authenticated;
DO $$
DECLARE
  columns_sql text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum)
    INTO columns_sql
    FROM pg_attribute
   WHERE attrelid = 'public.songs'::regclass AND attnum > 0 AND NOT attisdropped;
  EXECUTE format(
    'REVOKE INSERT (%1$s), UPDATE (%1$s) ON TABLE public.songs FROM PUBLIC, anon, authenticated',
    columns_sql
  );
END $$;

-- Existing owner RLS still applies. No other initial state is client-selectable.
CREATE POLICY songs_client_draft_only ON public.songs AS RESTRICTIVE
  FOR INSERT TO authenticated WITH CHECK (status = 'draft' AND user_id = auth.uid());

GRANT INSERT (
  user_id, title, prompt, style, lyrics, status, extra_context, vocals_only,
  beat_path, target_duration_sec, is_public, foul_mouth, foul_intensity,
  orchestration, orchestration_due_at
) ON TABLE public.songs TO authenticated;

GRANT UPDATE (
  title, prompt, style, lyrics, vocals_only, target_duration_sec, is_public,
  error_message, orchestration_due_at
) ON TABLE public.songs TO authenticated;

-- No browser grants for ownership transfers, unlocks, output files, Drive,
-- video fields, generation state changes or retry payloads.
GRANT INSERT, UPDATE ON TABLE public.songs TO service_role;
COMMIT;
