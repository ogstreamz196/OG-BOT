// The 1-minute wick sniper (the Boss, 2026-12-01: "Don't be scared to catch top of wicks in 1m
// candles to catch reversals for the same candle. Quick sniper entries and exits"). The reversal step
// read only finished candles, so it always came in a candle late. This reads the candle that's still
// forming: when it has spiked past the last LOOKBACK candles' high (or low) and snapped back, leaving
// a long wick, the reversal goes in on that same candle at market, the stop just past the wick's tip,
// and a quick 1R first target. Pure.
import type { Candle, TradePlan } from "./trade-signal";

/** Finished 1-minute candles whose high and low the spike has to clear. */
export const LOOKBACK = 15;
/** The wick has to be at least this share of the forming candle's range. */
export const MIN_WICK_SHARE = 0.55;
/** The stop sits this share of the candle's range past the wick's tip. */
export const TIP_BUFFER = 0.15;
/** The forming candle's range has to be at least this many times the average range (a real spike). */
export const MIN_SPIKE = 1.2;
/** Never below the account's 70% floor; the best wicks reach WICK_MAX. */
export const WICK_BASE = 72;
export const WICK_MAX = 88;

export type WickHit = {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  risk: number;
  confidencePct: number;
};

/**
 * A reversal off the forming candle's wick, or null. `closed` are finished 1-minute candles (oldest
 * first), `forming` the candle still open, `price` the price now (the entry).
 */
export function formingWickReversal(
  closed: Candle[],
  forming: Candle | undefined,
  price: number,
): WickHit | null {
  if (!forming || closed.length < LOOKBACK || !(price > 0)) return null;
  const recent = closed.slice(-LOOKBACK);
  const hi = Math.max(...recent.map((c) => c.h));
  const lo = Math.min(...recent.map((c) => c.l));
  const avg = recent.reduce((s, c) => s + (c.h - c.l), 0) / recent.length;
  const range = forming.h - forming.l;
  if (!(range > 0) || !(avg > 0) || range < MIN_SPIKE * avg) return null;
  const upper = forming.h - Math.max(forming.o, price);
  const lower = Math.min(forming.o, price) - forming.l;
  // Spiked above the recent high and back below it: sell the top of the wick.
  const sell = forming.h > hi && price < hi && upper >= MIN_WICK_SHARE * range;
  // Spiked below the recent low and back above it: buy the bottom of the wick.
  const buy = forming.l < lo && price > lo && lower >= MIN_WICK_SHARE * range;
  if (sell === buy) return null;
  const direction = sell ? "SELL" : "BUY";
  const tip = sell ? forming.h : forming.l;
  const stop = sell ? tip + TIP_BUFFER * range : tip - TIP_BUFFER * range;
  const risk = Math.abs(price - stop);
  if (!(risk > 0)) return null;
  // Surer with a longer wick and a bigger spike past the level.
  const wickShare = (sell ? upper : lower) / range;
  const sweep = (sell ? forming.h - hi : lo - forming.l) / avg;
  const pct = Math.round(
    Math.min(
      WICK_MAX,
      WICK_BASE +
        (wickShare - MIN_WICK_SHARE) * 30 +
        Math.min(1, sweep) * 6 +
        (range / avg - 1) * 2,
    ),
  );
  return { direction, entry: price, stop, risk, confidencePct: pct };
}

/** The trade from a wick hit: market entry now, targets at 1R, 1.5R and 2R (quick exits). Pure. */
export function wickSniperPlan(base: TradePlan, hit: WickHit, dp = 5): TradePlan {
  const side = hit.direction === "BUY" ? 1 : -1;
  const at = (k: number) => Number((hit.entry + side * k * hit.risk).toFixed(dp));
  const pct = hit.confidencePct;
  return {
    ...base,
    direction: hit.direction,
    entry: hit.entry,
    entryType: "market",
    entryNote: "Wick sniper (1m, same candle)",
    stop: Number(hit.stop.toFixed(dp)),
    targets: [at(1), at(1.5), at(2)],
    rr: "1:1",
    confidencePct: pct,
    confidence: pct >= 75 ? "High" : pct >= 62 ? "Medium" : "Low",
    quality: "Clean",
    qualityNote: undefined,
    caution: undefined,
    cautions: [],
    verdict: "trade",
    waitReason: undefined,
    setup: "Wick sniper",
    hedge: false,
    reversal: true,
  };
}
