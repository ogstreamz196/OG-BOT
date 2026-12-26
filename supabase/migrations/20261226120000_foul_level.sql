-- The savage slider (the Boss, 2026-12-26): 1 = today's savage OG B0T (the default), up to 4 = no mercy.
-- Safe to run again. Also run in the hub's og_bot schema.
ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS foul_level smallint NOT NULL DEFAULT 1
  CONSTRAINT user_preferences_foul_level_range CHECK (foul_level BETWEEN 1 AND 4);
