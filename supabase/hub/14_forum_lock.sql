-- 0G F0RUM: only the site writes to the room, only 18+ read it, and visitor ids stay on the server.
-- The live site's copy is supabase/migrations/20261229120000_forum_lock.sql. Safe to run again.
BEGIN;
ALTER TABLE og_bot.community_messages ENABLE ROW LEVEL SECURITY;

-- Members can't write to the room themselves: every line goes through the site (18+, private keys, limits, the judge).
DROP POLICY IF EXISTS "Users can post as themselves" ON og_bot.community_messages;

-- 18+ only, the same rule as bandOf() in src/lib/age-mode.ts. Read from the account itself, not the sign-in token,
-- which can be up to an hour old.
CREATE OR REPLACE FUNCTION og_bot.forum_adult()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
  SELECT coalesce((
    SELECT CASE
      WHEN u.raw_app_meta_data -> 'og_age' -> 'adult' = 'true'::jsonb THEN true
      WHEN u.raw_app_meta_data -> 'og_age' ->> 'm13' ~ '^\d{4}-\d{2}$'
       AND u.raw_app_meta_data -> 'og_age' ->> 'm18' ~ '^\d{4}-\d{2}$'
      THEN to_char(now() AT TIME ZONE 'utc', 'YYYY-MM') COLLATE "C" >= u.raw_app_meta_data -> 'og_age' ->> 'm18'
      ELSE false
    END
    FROM auth.users u WHERE u.id = auth.uid()
  ), false);
$$;
REVOKE ALL ON FUNCTION og_bot.forum_adult() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION og_bot.forum_adult() TO authenticated, service_role;

DROP POLICY IF EXISTS "Authenticated can read recent community" ON og_bot.community_messages;
DROP POLICY IF EXISTS "Adults read the recent room" ON og_bot.community_messages;
CREATE POLICY "Adults read the recent room" ON og_bot.community_messages
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) OR created_at > now() - interval '7 days')
    AND (SELECT og_bot.forum_adult())
  );

-- Reading is only for the live feed, and never the visitor id: whoever has it can claim that visitor's winnings.
REVOKE ALL ON og_bot.community_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, user_id, role, content, display_name, created_at, score_tenths)
  ON og_bot.community_messages TO authenticated;
REVOKE ALL ON og_bot.community_reports FROM PUBLIC, anon, authenticated;

-- One line is worth 0 to 1 O.G CA$H. A minus score used to be able to open up the daily limit.
ALTER TABLE og_bot.community_messages DROP CONSTRAINT IF EXISTS community_messages_score_check;
ALTER TABLE og_bot.community_messages ADD CONSTRAINT community_messages_score_check
  CHECK (score_tenths IS NULL OR score_tenths BETWEEN 0 AND 10);

-- Old lines signed with the first part of the member's email get the same neutral name the site uses now
-- (src/lib/public-name.ts).
UPDATE og_bot.community_messages m
SET display_name = 'OG member ' || left(m.user_id::text, 4)
FROM og_bot.profiles p
WHERE p.id = m.user_id AND m.role = 'user'
  AND lower(m.display_name) = lower(split_part(p.email, '@', 1));
COMMIT;
