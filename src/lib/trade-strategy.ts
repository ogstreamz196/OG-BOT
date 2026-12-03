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
//   falls). No daily brake: removed (the Boss, 2026-12-02: "no limits").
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

/**
 * Vantage's rebate per standard lot, in pounds, from the Boss's IB report (2026-12-03: forex 3.55 GBP on
 * 0.79 lots, commodities 13.20 on 1.04, crypto 2.77 on 4.27). Commodities are the metals (gold, silver,
 * gold crosses), oil and gas; crypto is bitcoin and ether; the other pairs are forex; indices pay nothing.
 * Shown to the Boss only (his Copy Trader B0T card), never in the signals group.
 */
export const REBATE_GBP_PER_LOT_BY_KIND = { commodity: 12.69, forex: 4.49, crypto: 0.65 } as const;
const COMMODITY_REBATE = new Set([
  "XAUUSD",
  "XAGUSD",
  "XAUEUR",
  "XAUAUD",
  "XAUJPY",
  "USOUSD",
  "UKOUSD",
  "NATGAS",
]);
const CRYPTO_REBATE = new Set(["BTCUSD", "ETHUSD"]);
const INDEX_REBATE = new Set(["US30", "NAS100", "GER40"]);

/** The rebate on one lot of a market, in pounds. Pure. */
export function rebateGbpPerLot(market: string): number {
  if (COMMODITY_REBATE.has(market)) return REBATE_GBP_PER_LOT_BY_KIND.commodity;
  if (CRYPTO_REBATE.has(market)) return REBATE_GBP_PER_LOT_BY_KIND.crypto;
  if (INDEX_REBATE.has(market)) return 0;
  return /^[A-Z]{6}$/.test(market) ? REBATE_GBP_PER_LOT_BY_KIND.forex : 0;
}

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
    gbp += v * rebateGbpPerLot(t.market);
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
