// Fib zones (the Boss, 2026-12-20: "Look at previous highs and lows and apply fibbanachi indicators to help with
// reversals", then "Yes build"). Every order on the account is saved with where it opened against the previous high
// and low: the highest high and lowest low of the 120 five-minute candles before the last 3, with the fib levels
// between them. A buy is measured from the high down (0 at the high, 1 at the low), a sell from the low up, so the
// same zone means the same thing on both sides. Each zone is then judged on its own trades per market and benched
// when it keeps losing (marketBenched's rule, with the 4-hour test trade), so the zones that turn price keep trading.
//
// Why a record and not a filter: on bitcoin's 5-minute candles (Sep to Dec 19, the bot's own reversal setups, 2,336
// trades, the spread counted) no zone won on its own in both halves (near a fib level -0.19R and -0.09R, at a
// previous high/low -0.19R and -0.11R, between levels -0.20R and -0.24R, all -0.19R and -0.16R), and fib targets
// did about the same as 1R. Gold couldn't be tested (no free 1-minute data), so the live results decide. Pure.
import { marketBenched, type FloodResult } from "./flood-rules";

export type FibZone = "shallow" | "f382" | "f500" | "f618" | "f786" | "between" | "prev" | "beyond";

export const FIB_ZONE_NAMES: Record<FibZone, string> = {
  shallow: "shallow pullback (under 0.3)",
  f382: "fib 0.382",
  f500: "fib 0.5",
  f618: "fib 0.618",
  f786: "fib 0.786",
  between: "between fib levels",
  prev: "at the previous high/low",
  beyond: "past the previous high/low",
};

/** Candles the zone is read from: the swing window plus the last 3. */
export const FIB_WINDOW = 120;
export const FIB_TOL = 0.05;
const LEVELS: [number, FibZone][] = [
  [0.382, "f382"],
  [0.5, "f500"],
  [0.618, "f618"],
  [0.786, "f786"],
];

type Bar = { h: number; l: number };

/**
 * How deep the move into this trade went, as a share of the previous swing (0 at the far extreme, 1 at the
 * previous high/low on the trade's side), and its zone. `entry` counts as the move's tip when it's further than
 * the last 3 candles went. Null without enough candles or a flat window.
 */
export function fibZone(
  candles: Bar[],
  direction: "BUY" | "SELL",
  entry?: number,
): { zone: FibZone; depth: number } | null {
  if (candles.length < 40) return null;
  const w = candles.slice(-(FIB_WINDOW + 3), -3);
  const last3 = candles.slice(-3);
  const hi = Math.max(...w.map((c) => c.h));
  const lo = Math.min(...w.map((c) => c.l));
  const span = hi - lo;
  if (!(span > 0) || !Number.isFinite(span)) return null;
  const e = Number.isFinite(entry) ? (entry as number) : NaN;
  const tip =
    direction === "BUY"
      ? Math.min(...last3.map((c) => c.l), Number.isFinite(e) ? e : Infinity)
      : Math.max(...last3.map((c) => c.h), Number.isFinite(e) ? e : -Infinity);
  const depth = direction === "BUY" ? (hi - tip) / span : (tip - lo) / span;
  if (!Number.isFinite(depth)) return null;
  let zone: FibZone = "between";
  if (depth > 1.05) zone = "beyond";
  else if (depth >= 0.9) zone = "prev";
  else if (depth < 0.3) zone = "shallow";
  else for (const [lv, z] of LEVELS) if (Math.abs(depth - lv) <= FIB_TOL) zone = z;
  return { zone, depth };
}

export type FibResult = FloodResult & { fib_zone?: string | null };

/** Whether trades opened in this zone keep losing on this market (untagged older trades don't count). */
export function fibZoneBenched(rows: FibResult[], market: string, zone: string): boolean {
  return marketBenched(
    rows.filter((r) => r.fib_zone === zone),
    market,
  );
}
