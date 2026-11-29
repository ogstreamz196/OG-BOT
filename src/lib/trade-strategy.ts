// The Boss's trading strategy (2026-11-29: "study the spread and form a
// strategy to maximise the number of trades and grow the balance slowly"),
// built on the bot's own record and the HFT lab:
//
// - Vantage's bitcoin spread (~$17) is bigger than most 1-minute bitcoin
//   moves: over 21 days bitcoin's 1- and 5-minute signals lost (−$596 on 191,
//   −$527 on 378 on the test account) and every short-hold bitcoin strategy
//   in the lab lost about one spread a trade. Bitcoin's 1-hour made money.
//   So bitcoin posts only from the 15-minute and 1-hour charts, and never its
//   worst setup (liquidity sweep & reclaim, −$750).
// - Gold made money on every chart (1-minute +$2,744 on 277, 5-minute
//   +$2,636 on 251): gold carries the trade count.
// - Slow growth on the Boss's account: 0.01 lot, one more 0.01 for every
//   GROWTH_STEP of balance gained since the start (and back down when it
//   falls), and a daily brake: after a DAILY_BRAKE loss in a day, no new
//   trades on the account until tomorrow.
//
// Pure and browser-safe.

/** The charts bitcoin may post from (its spread eats the faster ones). */
export const BTC_FRAMES = ["15m", "1h"] as const;
/** Setups that lost on bitcoin over the record and aren't posted there. */
export const BTC_BLOCKED_SETUPS = ["Liquidity sweep & reclaim"] as const;

/** Why this alert isn't part of the strategy, or null when it is. Pure. */
export function strategyBlocks(market: string, frame: string, setup?: unknown): string | null {
  if (!market.startsWith("BTC")) return null;
  if (!(BTC_FRAMES as readonly string[]).includes(frame.toLowerCase()))
    return `bitcoin only trades the 15-minute and 1-hour charts (its spread eats ${frame} moves)`;
  if (typeof setup === "string" && (BTC_BLOCKED_SETUPS as readonly string[]).includes(setup))
    return `${setup} loses on bitcoin`;
  return null;
}

/** Each step of this much balance gained adds 0.01 lot. */
export const GROWTH_STEP = 250;
export const BASE_LOT = 0.01;
/** The most the growth ladder goes to on its own. */
export const MAX_GROWTH_LOT = 0.1;

/**
 * The lot for the Boss's account: 0.01, plus 0.01 for each GROWTH_STEP the
 * balance is above where it started (never under 0.01, at most
 * MAX_GROWTH_LOT). Pure.
 */
export function growthLot(balance: number | null, start: number | null): number {
  if (balance == null || start == null || !Number.isFinite(balance) || !Number.isFinite(start))
    return BASE_LOT;
  const steps = Math.floor((balance - start) / GROWTH_STEP);
  const lot = BASE_LOT * (1 + Math.max(0, steps));
  return Math.round(Math.min(MAX_GROWTH_LOT, lot) * 100) / 100;
}

/** A day's loss that stops new trades on the account until tomorrow (3%). */
export const DAILY_BRAKE = 0.03;

/**
 * Whether today's closed trades have lost DAILY_BRAKE of the balance the day
 * started with (the balance now minus today's result). Pure.
 */
export function dailyBrakeHit(todayPnl: number, balanceNow: number | null): boolean {
  if (balanceNow == null || !Number.isFinite(balanceNow) || !Number.isFinite(todayPnl))
    return false;
  const dayStart = balanceNow - todayPnl;
  return dayStart > 0 && todayPnl <= -DAILY_BRAKE * dayStart;
}
