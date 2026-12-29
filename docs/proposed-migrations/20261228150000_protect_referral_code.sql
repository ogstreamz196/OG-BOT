-- RCODE-1. APPLIED LIVE 28 Dec 2026 with the owner's yes (query_database). Do not add it to supabase/migrations or drizzle/migrations: it is already there.
-- Targets public on Lovable Cloud. For the hub, run the same text with public. changed to og_bot.
--
-- Why: "Users update own profile" lets a signed-in member write any column of their own row, so one without a PRO ID
-- could take any unused referral code, such as the PRO ID somebody else is about to get, and be paid for their invites.
-- What changes: through the API only the service role changes a referral code. A member's own change is put back quietly,
-- like coin_balance, and the rest of their save goes through. No row is touched when this is applied.
-- The name matters: triggers run in name order, so this runs before zz_sync_referral_code_to_vip_id, which still gives
-- a member their PRO ID as their code, also when they change their username themselves.
-- Only UPDATE is guarded: a member has no rule to insert a row, and a new row gets its code from the column's default.
-- A direct database login (no API role at all: the SQL editor, scheduled jobs) works as before.
-- The app needs no change first: no code writes this column. Safe to run twice.
-- Tested by docs/proposed-migrations/protect_referral_code.check.mjs.
-- To undo: DROP TRIGGER protect_referral_code ON public.profiles; DROP FUNCTION public.protect_referral_code();
CREATE OR REPLACE FUNCTION public.protect_referral_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(auth.role(), 'service_role') <> 'service_role' THEN
    NEW.referral_code := OLD.referral_code;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_referral_code() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_referral_code ON public.profiles;
CREATE TRIGGER protect_referral_code BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_referral_code();
