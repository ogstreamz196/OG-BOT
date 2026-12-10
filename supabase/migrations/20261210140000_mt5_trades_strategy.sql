-- Results per strategy (the Boss, 2026-12-10): which strategy placed each order on the account, so each one is judged
-- and benched on its own trades (src/lib/strategy-records.ts). Idempotent; nothing is deleted.
ALTER TABLE public.mt5_trades ADD COLUMN IF NOT EXISTS strategy text;
CREATE INDEX IF NOT EXISTS mt5_trades_strategy_closed_idx ON public.mt5_trades (strategy, closed_at);
