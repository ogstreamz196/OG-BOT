// Flood mode's rules (the Boss, 2026-12-01: "opens 10 trades at a time and replaces any closed trades
// with open trades and all trades have much tighter tp and sl. Always analyse current 1minute or shorter
// time frame when generating flood signals. Merge this feature into HFT mode. So hft does its current
// rules and the remaining slots out of 10 get filled with flood rules."). Pure.

/** Flood signals read the 1-minute chart (the shortest the engine has). */
export const FLOOD_FRAME = "1m" as const;
/** A flood trade's stop is this share of the engine's stop distance (never under two spreads at Vantage). */
export const FLOOD_STOP_SHARE = 0.5;
/** A flood trade takes profit at this many dollars after the spread (the quick scalp). */
export const FLOOD_TP_USD = 2;
/** The confidence a flood signal needs (the same floor as every trade on the account). */
export const FLOOD_MIN_CONFIDENCE = 70;

type Plan = {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  targets: number[];
  confidencePct: number;
};

/** How many flood slots are free: the room left under the cap after the trades already open or waiting. */
export function floodSlots(open: number, max: number): number {
  return Math.max(0, max - Math.max(0, open));
}

/** The plan with flood's tighter levels: half the stop, targets at 1R, 2R and 3R of that stop. */
export function floodLevels<T extends Plan>(plan: T, dp: number): T {
  const r = Math.abs(plan.entry - plan.stop) * FLOOD_STOP_SHARE;
  const sign = plan.direction === "BUY" ? 1 : -1;
  const at = (k: number) => Number((plan.entry + sign * k * r).toFixed(dp));
  return { ...plan, stop: at(-1), targets: [at(1), at(2), at(3)] };
}

/** The card with flood's levels: the stop and take profit lines replaced, the timeframe line marked 🌊. */
export function floodCard(reply: string, plan: Plan, dp: number): string {
  return reply
    .split("\n")
    .map((l) => {
      if (l.startsWith("🛑")) return `🛑 My stop loss will be ${plan.stop.toFixed(dp)}`;
      if (l.startsWith("🎯")) return `🎯 I'll take profit at ${plan.targets[0].toFixed(dp)}`;
      if (l.startsWith("⏱")) return `${l} · 🌊 Flood`;
      return l;
    })
    .join("\n");
}

/** The strongest signals first, real trades only, at or over the floor. */
export function floodPicks<S extends { plan?: Plan & { feeds?: Record<string, unknown> } }>(
  built: (S | null)[],
): S[] {
  return built
    .filter((s): s is S =>
      Boolean(s?.plan && !s.plan.feeds?.bias && s.plan.confidencePct >= FLOOD_MIN_CONFIDENCE),
    )
    .sort((a, b) => b.plan!.confidencePct - a.plan!.confidencePct);
}

/**
 * Limit orders waiting at the broker, on top of the 10 open trades (the Boss, 2026-12-01: "As soon as u
 * have a clear signal in mind feel free to add to limit order book inside metatrader, upto additional 5
 * limit orders. Remember to diversify pairs with highest confidence which takes priority").
 */
export const LIMIT_ORDERS_MAX = 5;

export type BookOrder = { id: string; market: string; confidence: number };

/**
 * Whether a new limit order goes in the book: one per market (diversified), at most LIMIT_ORDERS_MAX.
 * A stronger signal takes the place of a weaker one (the same market's, else the weakest in the book).
 * Pure.
 */
export function limitBookChoice(
  book: BookOrder[],
  market: string,
  confidence: number,
): { place: boolean; replace?: string; why?: string } {
  const same = book.find((o) => o.market === market);
  if (same)
    return confidence > same.confidence
      ? { place: true, replace: same.id }
      : { place: false, why: `a stronger or equal limit order is already waiting on ${market}` };
  if (book.length < LIMIT_ORDERS_MAX) return { place: true };
  const weakest = [...book].sort((a, b) => a.confidence - b.confidence)[0];
  return confidence > weakest.confidence
    ? { place: true, replace: weakest.id }
    : {
        place: false,
        why: `${LIMIT_ORDERS_MAX} limit orders already waiting, all as strong or stronger`,
      };
}
