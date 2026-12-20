// Results per strategy (the Boss, 2026-12-10: "Always change up strat to avoid loosing, constantly learn and keep self
// improving", then "Do it now"). Every order on the account is saved with the strategy that placed it
// (mt5_trades.strategy, migration 20261210140000), so each strategy is judged on its own trades per market and goes on
// the bench by itself (the same rule as flood-rules.ts marketBenched, with probationDue's test trade), while the other
// strategies carry on. Pure.
import { marketBenched, streakPaused, type FloodResult } from "./flood-rules";

export type Strategy =
  | "ea"
  | "dca"
  | "grid"
  | "range"
  | "mirror"
  | "flood"
  | "hedge"
  | "reversal"
  | "hold"
  | "trend"
  | "bias"
  | "signal";

/** The strategy a plan's feeds say placed it; the most specific flag wins. */
export function strategyOf(feeds: Record<string, unknown> | null | undefined): Strategy {
  const f = feeds ?? {};
  // 🤖 EA MODE (ea-mode.ts) first: its trades are judged on their own.
  if (f.ea) return "ea";
  if (f.dca) return "dca";
  if (f.grid) return "grid";
  if (f.range || f.rangeHedge) return "range";
  if (f.mirror) return "mirror";
  if (f.flood) return "flood";
  if (f.hedge) return "hedge";
  if (f.reversal) return "reversal";
  if (f.hold) return "hold";
  if (f.trendTight) return "trend";
  if (f.bias) return "bias";
  return "signal";
}

export type StrategyResult = FloodResult & { strategy: string | null };

/** Whether this strategy keeps losing on this market (its own trades only; untagged old trades don't count). */
export function strategyBenched(
  rows: StrategyResult[],
  market: string,
  strategy: Strategy,
): boolean {
  const mine = rows.filter((r) => r.strategy === strategy);
  return marketBenched(mine, market);
}

/** A strategy on a market that just lost STREAK_LOSSES in a row sits out for a while (flood-rules streakPaused). */
export function strategyStreakPaused(
  rows: StrategyResult[],
  market: string,
  strategy: Strategy,
  now = Date.now(),
): boolean {
  return streakPaused(
    rows.filter((r) => r.strategy === strategy),
    market,
    now,
  );
}

/** The scoreboard: trades, wins and money per strategy, best first. */
export function scoreboard(
  rows: StrategyResult[],
): { strategy: string; trades: number; winPct: number; pnl: number }[] {
  const by = new Map<string, { trades: number; wins: number; pnl: number }>();
  for (const r of rows) {
    if (!r.strategy || !Number.isFinite(Number(r.profit))) continue;
    const s = by.get(r.strategy) ?? { trades: 0, wins: 0, pnl: 0 };
    s.trades++;
    if (Number(r.profit) > 0) s.wins++;
    s.pnl += Number(r.profit);
    by.set(r.strategy, s);
  }
  return [...by.entries()]
    .map(([strategy, s]) => ({
      strategy,
      trades: s.trades,
      winPct: Math.round((100 * s.wins) / s.trades),
      pnl: Math.round(s.pnl * 100) / 100,
    }))
    .sort((a, b) => b.pnl - a.pnl);
}
