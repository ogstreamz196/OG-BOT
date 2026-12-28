-- EMAIL-1. WAITING FOR THE OWNER'S YES. Kept out of supabase/migrations so nothing applies it before then.
-- Targets public on Lovable Cloud. For the hub, run the same text with public. changed to og_bot.
--
-- Why: "Users update own profile" lets a signed-in member write any column of their own row, so they could put the
-- owner's address in email. The server finds the owner, and who gets a Telegram note, by that address.
-- What changes: through the API only the service role changes a profile's email. A member's own change is put back
-- quietly, like coin_balance, and the rest of their save goes through. No row is touched when this is applied.
-- Only UPDATE is guarded: a member has no rule to insert a row, and the hub's ensure_member() creates one on the
-- member's own request with the address from their sign-in. Adding a recovery email changes the sign-in, not this.
-- A direct database login (no API role at all: the SQL editor, scheduled jobs) works as before.
-- The app needs no change first. Independent of protect_telegram_link. Safe to run twice.
-- Tested by docs/proposed-migrations/protect_profile_email.check.mjs.
-- To undo: DROP TRIGGER protect_profile_email ON public.profiles; DROP FUNCTION public.protect_profile_email();
CREATE OR REPLACE FUNCTION public.protect_profile_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(auth.role(), 'service_role') <> 'service_role' THEN
    NEW.email := OLD.email;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_email() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_profile_email ON public.profiles;
CREATE TRIGGER protect_profile_email BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_email();
