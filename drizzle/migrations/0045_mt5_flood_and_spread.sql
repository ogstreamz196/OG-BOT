-- Flood mode and the spread at entry, on each MT5 trade (the entries database). Server-only.
-- Safe to run more than once.

ALTER TABLE public.mt5_trades
  ADD COLUMN IF NOT EXISTS flood boolean NOT NULL DEFAULT false;
ALTER TABLE public.mt5_trades
  ADD COLUMN IF NOT EXISTS spread_at_entry numeric;

CREATE INDEX IF NOT EXISTS mt5_trades_flood_created_idx
  ON public.mt5_trades (flood, created_at DESC);
