// Learned minimum stops (the Boss, 2026-12-10: "lets improve the win rate", under "constantly learn and keep self
// improving"). The account's own results showed stops too close to the spread get knocked out by noise: gold trades
// with stops under 6 spreads won 29-32% and most of their losers closed inside 5 minutes; stops of 6+ spreads won
// 38-41%. So each market learns its own minimum stop, in spreads, from its last 14 days of closed trades: the
// smallest step that leaves too-close trades behind. It only ever widens the built-in minimum (risk-sizing.ts
// minStopSpreads), and the lot is cut so the same dollars stay at risk. Pure.
export const STOP_STEPS = [5, 6, 7, 8, 10];
export const STOP_LEARN_MIN = 12; // trades needed on each side of a step to judge it
export const STOP_TIGHT_WIN = 0.36; // trades under the step win less than this...
export const STOP_GAIN = 0.05; // ...and trades at or over it win at least this much more

export type StopResult = { market: string; profit: number | null; stopSpreads: number | null };

/** The learned minimum stop in spreads for a market, or null to keep the built-in one. */
export function learnedMinStopSpreads(rows: StopResult[], market: string): number | null {
  const mine = rows.filter(
    (r) => r.market === market && Number.isFinite(Number(r.profit)) && Number(r.stopSpreads) > 0,
  );
  const win = (xs: StopResult[]) => xs.filter((r) => Number(r.profit) > 0).length / xs.length;
  for (const step of STOP_STEPS) {
    const under = mine.filter((r) => Number(r.stopSpreads) < step);
    const over = mine.filter((r) => Number(r.stopSpreads) >= step);
    if (under.length < STOP_LEARN_MIN || over.length < STOP_LEARN_MIN) continue;
    const wu = win(under);
    // The smallest step that works: the least change that leaves the too-close trades behind.
    if (wu < STOP_TIGHT_WIN && win(over) >= wu + STOP_GAIN) return step;
  }
  return null;
}

/**
 * Stacking cap (the Boss, 2026-12-10: "improve the win rate"). Gold's 14 days showed a third trade the same way
 * on a market inside 10 minutes winning 27-35%, against 45-49% for the first two: piling into one move is how the
 * account lost most. So at most STACK_MAX same-direction entries per market in STACK_MINUTES; the slots go to
 * other markets and the other direction. Pure.
 */
export const STACK_MAX = 2;
export const STACK_MINUTES = 10;
export function stackFull(recentSameWay: number): boolean {
  return recentSameWay >= STACK_MAX;
}
