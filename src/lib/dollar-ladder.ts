// $5 mode (the Boss, 2026-12-02: "a master toggle in telegram which changes all tp to aim for 5usd. Then move
// tp up gradually as soon as price comes to 4usd profit and start trailing with sl so the minimum profit for
// the trade is 4usd. As soon as that same trade is above 3usd then move sl to 1usd profit"). Pure and
// browser-safe; the server side is runDollarLadder in mt5-autotrade.server.ts.

/** The take profit every trade aims for, in account dollars. */
export const DOLLAR_TP = 5;
/** Above this profit the stop locks DOLLAR_LOCK_1. */
export const DOLLAR_STEP_1 = 3;
export const DOLLAR_LOCK_1 = 1;
/** From this profit the stop trails, never below it. */
export const DOLLAR_TRAIL_FROM = 4;
/** While trailing: the stop sits this far behind the profit, the take profit this far ahead. */
export const DOLLAR_TRAIL_GAP = 1;
export const DOLLAR_TP_AHEAD = 1.5;
/** A level only moves at the broker once it has moved this many dollars (MetaApi's rate limit). */
export const DOLLAR_MIN_STEP = 0.2;

/** The targets the Boss can pick on the copy card (minus/plus), in dollars (the Boss, 2026-12-02). */
export const AIM_TARGETS = [2, 3, 5, 10, 15, 20, 30, 50] as const;

/** A stored target, or $5. Pure. */
export function aimTargetOf(v: unknown): number {
  const n = Number(v);
  // Any target from $1 to $500 (the lot bands move it off the list), to the nearest 50 cents.
  return Number.isFinite(n) && n >= 1 && n <= 500 ? Math.round(n * 2) / 2 : DOLLAR_TP;
}

/** One minus/plus step along AIM_TARGETS. Pure. */
export function stepAimTarget(current: number, dir: 1 | -1): number {
  const list = AIM_TARGETS as readonly number[];
  const c = aimTargetOf(current);
  // The next listed target above or below, wherever the lot band left it.
  const next = dir > 0 ? list.find((t) => t > c) : [...list].reverse().find((t) => t < c);
  return next ?? c;
}

/**
 * How the Aim low target follows the lot band (the Boss, 2026-12-02: "target changes by 50% of the lot size
 * increase instead of matching 1:1"): each band's middle lot against the small band's, half of that increase.
 * small 1x, medium about 2.17x (0.05-0.15 since 2026-12-03), large 5.5x (lot 10x, target +450%). Pure.
 */
const BAND_MIDDLE: Record<string, number> = { small: 0.03, medium: 0.1, large: 0.3 };
export function bandTargetFactor(band: string | undefined): number {
  const mid = BAND_MIDDLE[band ?? "small"] ?? BAND_MIDDLE.small;
  return 1 + 0.5 * (mid / BAND_MIDDLE.small - 1);
}

/** The target after a band change: moved by half the lot change, and back again when the band goes back. Pure. */
export function targetForBandChange(
  target: number,
  from: string | undefined,
  to: string | undefined,
): number {
  return aimTargetOf((aimTargetOf(target) * bandTargetFactor(to)) / bandTargetFactor(from));
}

/**
 * The ladder's levels for a target, keeping the Boss's $5 shape (lock +$1 above $3, trail from $4, $1
 * behind, $1.50 ahead): each one the same share of the target. Pure.
 */
export function ladderLevels(target: number = DOLLAR_TP) {
  const k = aimTargetOf(target) / DOLLAR_TP;
  return {
    tp: DOLLAR_TP * k,
    step1: DOLLAR_STEP_1 * k,
    lock1: DOLLAR_LOCK_1 * k,
    trailFrom: DOLLAR_TRAIL_FROM * k,
    gap: DOLLAR_TRAIL_GAP * k,
    ahead: DOLLAR_TP_AHEAD * k,
  };
}

/** The price where the trade makes `usd` dollars (closing price, spread already in MetaApi's profit). Pure. */
export function priceForProfit(
  o: { direction: "BUY" | "SELL"; entry: number; perDollarMove: number },
  usd: number,
): number {
  return o.direction === "BUY" ? o.entry + usd / o.perDollarMove : o.entry - usd / o.perDollarMove;
}

/**
 * The stop and take profit for an open trade in $5 mode, or null when nothing should move.
 * `perDollarMove` is dollars per one unit of price move for this position (lot x contract x quote-to-dollars).
 * Below $3 nothing changes (the TP was set to $5 when the order went in). Above $3 the stop locks $1. From
 * $4 the stop trails $1 behind the profit (never under $4) and the take profit stays $1.50 ahead (never under
 * $5). Neither ever moves backwards. Pure.
 */
export function dollarLadder(o: {
  direction: "BUY" | "SELL";
  entry: number;
  perDollarMove: number;
  /** The position's profit now, in dollars. */
  profit: number;
  /** Where the stop and take profit are now (NaN or 0 when unset). */
  stop: number;
  tp: number;
  /** The Boss's target in dollars (AIM_TARGETS), $5 by default. */
  target?: number;
}): { stop: number | null; tp: number | null } | null {
  const L = ladderLevels(o.target);
  if (!(o.perDollarMove > 0) || !Number.isFinite(o.profit) || o.profit <= L.step1) return null;
  const side = o.direction === "BUY" ? 1 : -1;
  const at = (usd: number) => priceForProfit(o, usd);
  const better = (a: number, b: number) => !Number.isFinite(b) || b <= 0 || (a - b) * side > 0;
  const lockUsd = o.profit >= L.trailFrom ? Math.max(L.trailFrom, o.profit - L.gap) : L.lock1;
  const stopWant = at(lockUsd);
  const tpWant = o.profit >= L.trailFrom ? at(Math.max(L.tp, o.profit + L.ahead)) : NaN;
  const step = DOLLAR_MIN_STEP / o.perDollarMove;
  const stop =
    better(stopWant, o.stop) && (!(o.stop > 0) || Math.abs(stopWant - o.stop) >= step)
      ? stopWant
      : null;
  const tp =
    Number.isFinite(tpWant) &&
    better(tpWant, o.tp) &&
    (!(o.tp > 0) || Math.abs(tpWant - o.tp) >= step)
      ? tpWant
      : null;
  return stop == null && tp == null ? null : { stop, tp };
}

/**
 * The take profit that matches the Boss's Telegram target (the Boss, 2026-12-02: "tighten the tp according to
 * target tp set in telegram"): the price where this trade makes `target` dollars. A trade's TP was set from the
 * target when it went in, and stayed there when the target changed; this brings it back to the target. An
 * open trade (pass its profit) follows the target until it reaches the trail point, then the ladder above
 * moves it; a waiting order (no profit; pass the spread) adds the spread, as when it was placed. Null when it
 * already matches (within DOLLAR_MIN_STEP). Pure.
 */
export function tpForTarget(o: {
  direction: "BUY" | "SELL";
  entry: number;
  perDollarMove: number;
  tp: number;
  target?: number;
  /** An open trade's profit now (dollars); leave out for a waiting order. */
  profit?: number;
  /** A waiting order's spread (price), added on top as at placement. */
  spread?: number;
}): number | null {
  const L = ladderLevels(o.target);
  if (!(o.perDollarMove > 0) || !(o.entry > 0)) return null;
  if (o.profit != null && (!Number.isFinite(o.profit) || o.profit >= L.trailFrom)) return null;
  const side = o.direction === "BUY" ? 1 : -1;
  const want = priceForProfit(o, L.tp) + side * Math.max(0, o.spread ?? 0);
  const step = DOLLAR_MIN_STEP / o.perDollarMove;
  if (o.tp > 0 && Math.abs(want - o.tp) < step) return null;
  return want;
}
