// The Boss's trading strategy (2026-11-29: "study the spread and form a
// strategy to maximise the number of trades and grow the balance slowly"),
// built on the bot's own record and the HFT lab:
//
// - Vantage's bitcoin spread (~$17) is bigger than most 1-minute bitcoin
//   moves. The Boss (2026-11-29: "should trade again") put bitcoin back on
//   every chart. A trade that hasn't cleared the spread stays open, and once
//   it's in profit after the spread its stop moves to profit (the bot closes
//   at market, as before). Bitcoin still never posts its worst setup
//   (liquidity sweep & reclaim, −$750).
// - Gold made money on every chart (1-minute +$2,744 on 277, 5-minute
//   +$2,636 on 251): gold carries the trade count.
// - Slow growth on the Boss's account: 0.01 lot, one more 0.01 for every
//   GROWTH_STEP of balance gained since the start (and back down when it
//   falls), and a daily brake: after a DAILY_BRAKE loss in a day, no new
//   trades on the account until tomorrow.
//
// Pure and browser-safe.

/** Setups that lost on bitcoin over the record and aren't posted there. */
export const BTC_BLOCKED_SETUPS = ["Liquidity sweep & reclaim"] as const;

/** Why this alert isn't part of the strategy, or null when it is. Pure. */
export function strategyBlocks(market: string, frame: string, setup?: unknown): string | null {
  if (!market.startsWith("BTC")) return null;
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

/**
 * Vantage's rebate per standard lot, in pounds, from the Boss's IB report
 * (2026-11-29: commodities ~£8.80 a lot, e.g. 91.91 GBP on 10.53 lots; crypto
 * ~£0.79, e.g. 370.59 GBP on 468.62 lots). Commodities are gold, silver and
 * oil; forex isn't in that report yet, so it counts as 0. Shown to the Boss
 * only (his Copy Trader B0T card), never in the signals group.
 */
export const REBATE_GBP_PER_LOT: Record<string, number> = {
  XAUUSD: 8.8,
  XAGUSD: 8.8,
  USOUSD: 8.8,
  BTCUSD: 0.79,
  ETHUSD: 0.79,
};

/** The rebate earned on closed trades (market and lots), in pounds, and the lots. Pure. */
export function rebateEarned(trades: { market: string; volume: number | string | null }[]): {
  gbp: number;
  lots: number;
} {
  let gbp = 0;
  let lots = 0;
  for (const t of trades) {
    const v = Number(t.volume) || 0;
    lots += v;
    gbp += v * (REBATE_GBP_PER_LOT[t.market] ?? 0);
  }
  return { gbp: Math.round(gbp * 100) / 100, lots: Math.round(lots * 100) / 100 };
}

/**
 * What MetaApi charges to keep the Boss's account running, in dollars an hour (the Boss's MetaApi
 * rates page, 2026-12-01, London region, high reliability: cloud-g2 $0.0127575 an hour, cloud-g1
 * $0.0398671875). The bot creates accounts as cloud-g2. A fixed cost, not per trade, so it never
 * changes a trade: it comes off the month's profit on the Boss's card. Each fresh deployment also
 * costs a one-off fee (g2 $0.076545); the bot never undeploys the account, so that's rare.
 */
export const METAAPI_USD_PER_HOUR = 0.0127575;
/** Pounds to dollars for the rebate in the month's total (a round figure, shown as "about"). */
export const GBP_TO_USD = 1.27;

/** MetaApi's hosting cost between two times, in dollars. Pure. */
export function metaApiHostingUsd(
  fromMs: number,
  toMs: number,
  perHour = METAAPI_USD_PER_HOUR,
): number {
  const hours = Math.max(0, toMs - fromMs) / 3_600_000;
  return Math.round(hours * perHour * 100) / 100;
}

/** The month so far after costs: trade profit, plus the rebate, minus MetaApi. Pure. */
export function monthAfterCosts(m: { pnlUsd: number; rebateGbp: number; hostingUsd: number }): {
  pnlUsd: number;
  rebateUsd: number;
  hostingUsd: number;
  netUsd: number;
} {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const rebateUsd = r2(m.rebateGbp * GBP_TO_USD);
  return {
    pnlUsd: r2(m.pnlUsd),
    rebateUsd,
    hostingUsd: r2(m.hostingUsd),
    netUsd: r2(m.pnlUsd + rebateUsd - m.hostingUsd),
  };
}
