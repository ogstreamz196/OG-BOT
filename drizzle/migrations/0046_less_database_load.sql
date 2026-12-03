-- Less database load (the Boss, 2026-12-03: "reduce the database usage by whatever won't harm the frequency
-- of trades"). Both steps are safe to run again.

-- 1. site_content is rewritten every minute by the signals (a 129 KB spread model, the scan log, the learning
--    settings), and every write was decoded and sent to Realtime, which no page listens to for this table
--    (the site reads it with plain queries). Realtime's WAL reader was the database's single biggest cost.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'site_content'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.site_content;
  END IF;
END $$;

-- 2. The alert bar's read of finished shadows by market and reason (about 180 ms each, the slowest query).
CREATE INDEX IF NOT EXISTS signal_shadows_market_reason_idx
  ON public.signal_shadows (market, reason, created_at DESC);
