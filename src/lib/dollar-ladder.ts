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
}): { stop: number | null; tp: number | null } | null {
  if (!(o.perDollarMove > 0) || !Number.isFinite(o.profit) || o.profit <= DOLLAR_STEP_1)
    return null;
  const side = o.direction === "BUY" ? 1 : -1;
  const at = (usd: number) => priceForProfit(o, usd);
  const better = (a: number, b: number) => !Number.isFinite(b) || b <= 0 || (a - b) * side > 0;
  const lockUsd =
    o.profit >= DOLLAR_TRAIL_FROM
      ? Math.max(DOLLAR_TRAIL_FROM, o.profit - DOLLAR_TRAIL_GAP)
      : DOLLAR_LOCK_1;
  const stopWant = at(lockUsd);
  const tpWant =
    o.profit >= DOLLAR_TRAIL_FROM ? at(Math.max(DOLLAR_TP, o.profit + DOLLAR_TP_AHEAD)) : NaN;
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
