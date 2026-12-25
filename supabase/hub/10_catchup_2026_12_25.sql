-- Leaving Lovable step 1 (2026-12-25): og_bot brought level with every migration. verify_migrations.sql found these
-- 5 objects missing in the hub (from 20261130010000, 20261203100000, 20261210140000, 20261221090000); applied to the
-- hub as migration og_bot_catchup_2026_12_25. Afterwards verify_migrations.sql returned no rows, and all 80 tables
-- of Lovable Cloud's public schema exist in og_bot. Idempotent.
ALTER TABLE og_bot.mt5_trades ADD COLUMN IF NOT EXISTS flood boolean NOT NULL DEFAULT false;
ALTER TABLE og_bot.mt5_trades ADD COLUMN IF NOT EXISTS spread_at_entry numeric;
CREATE INDEX IF NOT EXISTS mt5_trades_flood_created_idx ON og_bot.mt5_trades (flood, created_at DESC);
CREATE INDEX IF NOT EXISTS signal_shadows_market_reason_idx ON og_bot.signal_shadows (market, reason, created_at DESC);
ALTER TABLE og_bot.mt5_trades ADD COLUMN IF NOT EXISTS strategy text;
CREATE INDEX IF NOT EXISTS mt5_trades_strategy_closed_idx ON og_bot.mt5_trades (strategy, closed_at);
ALTER TABLE og_bot.mt5_trades ADD COLUMN IF NOT EXISTS fib_zone text;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'og_bot' AND tablename = 'site_content') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE og_bot.site_content;
  END IF;
END $$;
