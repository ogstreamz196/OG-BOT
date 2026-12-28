-- TGLINK-1. APPLIED LIVE 28 Dec 2026 with the owner's yes (query_database). Do not add it to supabase/migrations or drizzle/migrations: it is already there.
-- Targets public on Lovable Cloud. For the hub, run the same text with public. changed to og_bot.
--
-- Why: "Users update own profile" lets a signed-in member write any column of their own row, so they could type
-- somebody else's (unlinked) Telegram number into telegram_chat_id and be treated as that person by the bot.
-- What changes: through the API only the service role sets the number, username, link code and linked date. A member's
-- own change to them is put back quietly, like coin_balance, and the rest of their save goes through. The one thing a
-- member may do is empty their own number, which clears all four. No row is touched when this is applied.
-- A direct database login (no API role at all: the SQL editor, scheduled jobs) works as before.
-- The app needs no change first: every write already goes through the server. Safe to run twice.
-- Tested by docs/proposed-migrations/protect_telegram_link.check.mjs.
-- To undo: DROP TRIGGER protect_telegram_link ON public.profiles; DROP FUNCTION public.protect_telegram_link();
CREATE OR REPLACE FUNCTION public.protect_telegram_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF coalesce(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' OR (OLD.telegram_chat_id IS NOT NULL AND NEW.telegram_chat_id IS NULL) THEN
    -- A new row starts unlinked; a member emptying their own number unlinks it.
    NEW.telegram_chat_id := NULL;
    NEW.telegram_username := NULL;
    NEW.telegram_link_token := NULL;
    NEW.telegram_linked_at := NULL;
  ELSE
    NEW.telegram_chat_id := OLD.telegram_chat_id;
    NEW.telegram_username := OLD.telegram_username;
    NEW.telegram_link_token := OLD.telegram_link_token;
    NEW.telegram_linked_at := OLD.telegram_linked_at;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_telegram_link() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS protect_telegram_link ON public.profiles;
CREATE TRIGGER protect_telegram_link BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_telegram_link();
