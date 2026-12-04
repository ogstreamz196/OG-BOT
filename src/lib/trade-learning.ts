// Learning from the Boss's own trades (the Boss, 2026-12-04: "learn from my data n tweak strat"). Pure.
//
// What the record showed (Vantage, Dec 1-4, every closed trade with its spread):
// - A signal whose own stop was closer than the bot's minimum (5 spreads on gold, 4 elsewhere) was widened
//   to that minimum at the broker and mostly lost: gold 67 trades, 28% won, -$283; other pairs 51 trades,
//   33% won, -$88. With a wide enough stop of their own: gold 50%, bitcoin 68%.
// - Confidence didn't predict wins: 85-89% won 45% (-$538 over 21 days) while 75-79% won 73% (+$104). The
//   lot range made the "surest" trades the biggest, so the losers were the biggest.
// So: a signal with too tight a stop is kept as a practice (shadow) trade instead of trading, and the lot
// inside the card's range follows how that market and side has really been doing, not its confidence.

/** Fewer than this many closed trades on a market and side: not enough to learn from yet. */
export const LEARN_MIN_TRADES = 10;
/** How many of the latest closed trades on a market and side are looked at. */
export const LEARN_WINDOW = 30;
/** Win rate at which the lot is the bottom of the range, and at which it reaches the top. */
export const LEARN_WR_LOW = 0.45;
export const LEARN_WR_HIGH = 0.7;

/** Whether the signal's own stop is closer than the bot's minimum for this market, in spreads. */
export function stopTooTight(stopDistance: number, spread: number, minSpreads: number): boolean {
  if (!(spread > 0) || !(stopDistance >= 0) || !(minSpreads > 0)) return false;
  return stopDistance < minSpreads * spread - 1e-12;
}

/**
 * Where in the lot range a market and side has earned (0 = bottom, 1 = top), from the profits of its
 * latest closed trades (newest first). null when there are too few to tell (the old rule then applies).
 * Losing money overall puts it at the bottom whatever the win rate.
 */
export function learnedLotShare(profits: number[]): number | null {
  const xs = profits.filter((p) => Number.isFinite(p)).slice(0, LEARN_WINDOW);
  if (xs.length < LEARN_MIN_TRADES) return null;
  const net = xs.reduce((a, b) => a + b, 0);
  if (net < 0) return 0;
  const wr = xs.filter((p) => p > 0).length / xs.length;
  return Math.min(1, Math.max(0, (wr - LEARN_WR_LOW) / (LEARN_WR_HIGH - LEARN_WR_LOW)));
}

/** The most the lot may be in the range [lo, hi] for a learned share, rounded down to 0.01. */
export function learnedLotCap(lo: number, hi: number, share: number): number {
  const s = Math.min(1, Math.max(0, share));
  return Math.max(lo, Math.floor((lo + (hi - lo) * s) * 100 + 1e-9) / 100);
}
