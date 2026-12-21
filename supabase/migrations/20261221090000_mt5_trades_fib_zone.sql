-- Fib zones (the Boss, 2026-12-20: "Look at previous highs and lows and apply fibbanachi indicators to help with
-- reversals", then "Yes build"): where each order opened against the previous high and low of the last 120
-- five-minute candles (src/lib/fib-zone.ts), so every zone is judged and benched on its own trades. Idempotent;
-- nothing is deleted.
ALTER TABLE public.mt5_trades ADD COLUMN IF NOT EXISTS fib_zone text;
