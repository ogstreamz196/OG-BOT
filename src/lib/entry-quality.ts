// Win rate without fewer trades (the Boss, 2026-12-03: "do all 3 fixes but don't reduce frequency of trades").
// Today's record: 153 bitcoin sells and no buys while bitcoin climbed about $2,700, and 126 gold buys while
// gold dipped; strong signals went in at market up to a whole stop away from their planned entry. So:
//  1. A waiting entry goes in at market only near its planned price (signal-entry.ts NEAR_ENTRY_R);
//     further away it waits in MetaTrader as a limit order at that price.
//  2. A trade against both the 1-hour and the 15-minute trend isn't dropped: it waits as a limit order
//     half a stop further on (sells higher, buys lower), where a counter-trend entry has room.
//  3. After LOSS_STREAK losses in a row on one market and side, that side places nothing for
//     STREAK_PAUSE_MS after the last loss (a real pause since the Boss's 2026-12-03 screenshots of two
//     clusters of gold buys stopping out together; waiting deeper wasn't enough).
// Pure and browser-safe.

/** Losses in a row on one market and side before that side pauses. */
export const LOSS_STREAK = 3;
/** How long after the last of those losses the side places nothing. */
export const STREAK_PAUSE_MS = 30 * 60_000;
/** How much further on (a share of the stop distance) a weak trade's limit waits. */
export const DEEPER_R = 0.5;

type Side = "BUY" | "SELL";

/** The arrow a summary trend gives for a frame ("1H ↑" → "up"), or null. Pure. */
export function trendOf(
  trends: readonly string[] | undefined,
  frame: string,
): "up" | "down" | null {
  const t = (trends ?? []).find((x) =>
    x.trim().toUpperCase().startsWith(`${frame.toUpperCase()} `),
  );
  if (!t) return null;
  if (/[↑⬆▲]/.test(t)) return "up";
  if (/[↓⬇▼]/.test(t)) return "down";
  return null;
}

/** True when the 1-hour and the 15-minute charts both run against this side. Pure. */
export function againstTrend(direction: Side, trends: readonly string[] | undefined): boolean {
  const against = direction === "BUY" ? "down" : "up";
  const h = trendOf(trends, "1H");
  const m = trendOf(trends, "15M");
  if (h != null && m != null) return h === against && m === against;
  // A chart read without both (a 1-minute read lists 15M/5M/1M): its two higher frames, listed first.
  const arrow = (t: string | undefined) => (t ? trendOf([t], t.trim().split(/\s+/)[0]) : null);
  return arrow(trends?.[0]) === against && arrow(trends?.[1]) === against;
}

/** Markets that never trade against the 1-hour trend (the Boss, 2026-12-03: OK'd). */
export const WITH_TREND_ONLY = new Set(["BTCUSD"]);

/**
 * True when this market never trades against the higher trend and this side runs against the 1-hour chart
 * (a read without a 1H arrow uses its highest frame, listed first). A flat or missing arrow lets it trade.
 * A hedge always may (the Boss, 2026-12-04: "btc yes hedge"): it's meant to go the other way. Pure.
 */
export function blockedByTrend(
  market: string,
  direction: Side,
  trends: readonly string[] | undefined,
  hedge = false,
): boolean {
  if (hedge || !WITH_TREND_ONLY.has(market)) return false;
  const first = trends?.[0];
  const t =
    trendOf(trends, "1H") ?? (first ? trendOf([first], first.trim().split(/\s+/)[0]) : null);
  return t === (direction === "BUY" ? "down" : "up");
}

/**
 * Whether this market and side is on a losing streak: its last LOSS_STREAK closed trades all lost and the
 * last of them closed within STREAK_PAUSE_MS. `closed` is newest first, any markets. Pure.
 */
export function onLosingStreak(
  closed: readonly { market: string; direction: string; profit: number | null; closedAt: number }[],
  market: string,
  direction: Side,
  now: number,
): boolean {
  const mine = closed.filter((t) => t.market === market && t.direction === direction);
  const last = mine.slice(0, LOSS_STREAK);
  if (last.length < LOSS_STREAK) return false;
  if (!last.every((t) => t.profit != null && t.profit < 0)) return false;
  return now - last[0].closedAt < STREAK_PAUSE_MS;
}

type Levels = {
  direction: Side;
  entry: number;
  stop: number;
  entryType?: "market" | "limit" | "stop";
  targets?: number[];
};

/**
 * The same trade waiting `r` stop-distances further on as a limit order (sells higher, buys lower), with
 * its stop and targets moved by the same amount, so its risk and reward stay the same. Pure.
 */
export function deeperLimit<T extends Levels>(plan: T, r: number = DEEPER_R): T {
  const risk = Math.abs(plan.entry - plan.stop);
  if (!(risk > 0) || !(r > 0)) return plan;
  const d = (plan.direction === "SELL" ? 1 : -1) * risk * r;
  return {
    ...plan,
    entry: plan.entry + d,
    entryType: "limit",
    stop: plan.stop + d,
    ...(plan.targets ? { targets: plan.targets.map((t) => t + d) } : {}),
  };
}
