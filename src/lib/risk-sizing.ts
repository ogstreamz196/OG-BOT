// Account risk sizing for the MT5 bot (docs/RISK-SIZING-SPEC.md). Pure and browser-safe.
import { PAIRS } from "./pair-universe";

// Money is in dollars of account profit or loss after the spread. Vantage's contract sizes: gold 100 oz
// per lot, bitcoin 1 coin per lot. Spreads are the broker's live numbers, passed in by the caller.

/** The account risk the Boss can set, as a share of the balance. */
export const RISK_STEPS = [10, 25, 50] as const;
export type RiskPct = (typeof RISK_STEPS)[number];
export const DEFAULT_RISK_PCT: RiskPct = 10;

/** TP1 in account dollars at the lowest risk step. Each step up in risk grows it by 50% (the Boss, 2026-11-30). */
export const TP1_BASE_USD = 10;
export const TP1_GROWTH = 1.5;

/** Vantage's contract size per lot, by market: gold and bitcoin, then the pairs in pair-universe.ts. */
export const CONTRACT_SIZE: Record<string, number> = {
  XAUUSD: 100,
  BTCUSD: 1,
  // Only instruments whose contract size is confirmed: null means listed, not traded.
  ...Object.fromEntries(
    PAIRS.filter((p) => p.contractSize != null).map((p) => [p.market, p.contractSize as number]),
  ),
};

export const LOT_STEP = 0.01;
export const MIN_LOT = 0.01;
/** Normal trades are capped here; scalps use SCALP_LOT and sit outside the risk budget. */
export const NORMAL_MAX_LOT = 0.02;
/** Gold never trades bigger than this on the Boss's account, whatever the lot band or the card shows
 * (the Boss, 2026-12-03: "make gold max at 0.08 from now"; was 0.2). */
export const GOLD_MAX_LOT = 0.08;
/** A lot with the per-market cap applied (gold: GOLD_MAX_LOT). Pure. */
export function cappedLot(market: string, lot: number): number {
  return market === "XAUUSD" ? Math.min(lot, GOLD_MAX_LOT) : lot;
}
export const SCALP_LOT = 0.02;
/**
 * The most any one trade may lose at its stop, in dollars (the Boss, 2026-12-11: "Set new rule so max loss on any
 * trade is capped at 30usd", after a silver sell at the medium band's 0.05 lot lost $141.25: silver is 5,000 oz a
 * lot, so its 0.555 stop cost $139). The lot is cut to fit; a trade that loses more even at the smallest lot is
 * skipped. A gap past the stop can still cost a little more.
 */
export const MAX_TRADE_LOSS_USD = 30;
/** The biggest lot (≤ lot) whose stop loses at most MAX_TRADE_LOSS_USD, or null when even MIN_LOT loses more. Pure. */
export function lotForMaxLoss(lot: number, riskPerLot: number, maxUsd = MAX_TRADE_LOSS_USD): number | null {
  if (!(riskPerLot > 0)) return null;
  const fit = Math.floor((maxUsd / riskPerLot) / LOT_STEP + 1e-9) * LOT_STEP;
  if (fit < MIN_LOT) return null;
  return Math.min(lot, Math.round(fit * 100) / 100);
}
/** The stop that loses exactly maxUsd on this lot (spread included), or null if the spread alone is more. Pure. */
export function stopForMaxLoss(
  t: { direction: "BUY" | "SELL"; entry: number; volume: number },
  perPriceUnitPerLot: number,
  spread: number,
  maxUsd = MAX_TRADE_LOSS_USD,
): number | null {
  const room = maxUsd / (perPriceUnitPerLot * t.volume) - Math.max(0, spread);
  if (!(room > 0)) return null;
  return t.direction === "BUY" ? t.entry - room : t.entry + room;
}
/**
 * A stop is never closer than this many spreads, so the spread alone can't stop a trade out. Four (was
 * two): a market order fills on the far side of the spread, and two spreads left too little room (the
 * Boss, 2026-12-01: "set the SL further away from entry because the spread is too close for market
 * execution"). The lot is sized on this stop, so the risk in dollars stays the same.
 */
export const MIN_STOP_SPREADS = 4;

export function isRiskPct(v: unknown): v is RiskPct {
  return (RISK_STEPS as readonly number[]).includes(Number(v));
}

/** The setting from whatever was stored; anything unknown falls back to the default. */
export function riskPctOf(v: unknown): RiskPct {
  return isRiskPct(Number(v)) ? (Number(v) as RiskPct) : DEFAULT_RISK_PCT;
}

/** TP1 in account dollars for a risk step: $10 at 10%, $15 at 25%, $22.50 at 50%. */
export function tp1Usd(riskPct: RiskPct): number {
  const steps = RISK_STEPS.indexOf(riskPct);
  return Math.round(TP1_BASE_USD * Math.pow(TP1_GROWTH, steps) * 100) / 100;
}

/**
 * The currency a market's profit is paid in (the Boss, 2026-12-01: crosses auto-trade too, so profit in yen,
 * euros or rand is turned into dollars). Oil, gas, the US indices and crypto pay in dollars; the DAX in euros;
 * six-letter pairs (and gold crosses) in their last three letters. Pure.
 */
export function quoteCurrency(market: string): string {
  const m = market.toUpperCase();
  if (m === "GER40") return "EUR";
  if (m === "US30" || m === "NAS100" || m === "NATGAS" || m === "USOUSD" || m === "UKOUSD")
    return "USD";
  return /^[A-Z]{6}$/.test(m) ? m.slice(3) : "USD";
}

/** The pair whose price gives a currency's value in dollars, and whether to invert it (USDJPY: 1/price). */
export const USD_RATE_PAIR: Record<string, { pair: string; invert: boolean }> = {
  EUR: { pair: "EURUSD", invert: false },
  GBP: { pair: "GBPUSD", invert: false },
  AUD: { pair: "AUDUSD", invert: false },
  NZD: { pair: "NZDUSD", invert: false },
  JPY: { pair: "USDJPY", invert: true },
  CAD: { pair: "USDCAD", invert: true },
};

/**
 * Dollars per one unit of the market's profit currency: 1 for dollars; 1/price for a USD/xxx pair (its own
 * price converts it); otherwise from another pair's mid price (USD_RATE_PAIR, `mids`). NaN when unknown, so
 * the sizing refuses the trade instead of guessing. Pure.
 */
export function quoteToUsd(
  market: string,
  price: number,
  mids: Record<string, number> = {},
): number {
  const q = quoteCurrency(market);
  if (q === "USD") return 1;
  if (/^USD[A-Z]{3}$/.test(market.toUpperCase())) return price > 0 ? 1 / price : NaN;
  const via = USD_RATE_PAIR[q];
  const mid = via ? Number(mids[via.pair]) : NaN;
  if (!(mid > 0)) return NaN;
  return via.invert ? 1 / mid : mid;
}

/**
 * Dollars at risk per 1.0 lot for a stop distance and spread in price terms (the spread is paid on the way in
 * and out). `quoteUsd` turns the profit currency into dollars (quoteToUsd); a market that doesn't pay in
 * dollars needs it, or the answer is NaN.
 */
export function riskPerLotUsd(
  market: string,
  stopDistance: number,
  spread: number,
  quoteUsd?: number,
): number {
  const contract = CONTRACT_SIZE[market];
  const q = quoteUsd ?? (quoteCurrency(market) === "USD" ? 1 : NaN);
  if (!contract || !(stopDistance > 0) || !(spread >= 0) || !(q > 0)) return NaN;
  return (stopDistance + spread) * contract * q;
}

/**
 * Gold's stop is never closer than this many spreads (the Boss's 2026-12-03 screenshots: gold buys with
 * 1.8-point stops on a 0.47 spread stopped out in clusters).
 */
export const GOLD_MIN_STOP_SPREADS = 5;

/** The fewest spreads a stop on this market may be. */
export function minStopSpreads(market?: string): number {
  return market === "XAUUSD" ? GOLD_MIN_STOP_SPREADS : MIN_STOP_SPREADS;
}

/** Stop distance the bot will use: never closer than minStopSpreads(market) spreads. */
export function effectiveStopDistance(stopDistance: number, spread: number, market?: string): number {
  return Math.max(stopDistance, minStopSpreads(market) * spread);
}

/**
 * A lot picked for one stop distance, cut so the same dollars are at risk on a wider stop (rounded down to
 * LOT_STEP, never under MIN_LOT). Pure.
 */
export function lotForWiderStop(lot: number, pickedFor: number, stop: number): number {
  if (!(stop > pickedFor) || !(pickedFor > 0)) return lot;
  const cut = Math.floor((lot * pickedFor) / stop / LOT_STEP + 1e-9) * LOT_STEP;
  return Math.max(MIN_LOT, Math.round(cut * 100) / 100);
}

/**
 * The lot for a normal trade: the unused part of the account's risk budget divided by the risk per lot,
 * rounded down to LOT_STEP and capped at NORMAL_MAX_LOT. Null when even MIN_LOT doesn't fit the budget.
 */
export function sizeNormalLot(args: {
  balance: number;
  riskPct: RiskPct;
  openRiskUsd: number;
  market: string;
  stopDistance: number;
  spread: number;
  /** Dollars per unit of the profit currency (quoteToUsd); needed for markets that don't pay in dollars. */
  quoteUsd?: number;
}): { lot: number; riskUsd: number } | null {
  const { balance, riskPct, openRiskUsd, market, spread } = args;
  if (!(balance > 0)) return null;
  const stop = effectiveStopDistance(args.stopDistance, spread, market);
  const perLot = riskPerLotUsd(market, stop, spread, args.quoteUsd);
  if (!Number.isFinite(perLot) || perLot <= 0) return null;
  const budget = (balance * riskPct) / 100 - Math.max(0, openRiskUsd);
  if (budget <= 0) return null;
  const steps = Math.floor(budget / perLot / LOT_STEP + 1e-9);
  const lot = Math.min(NORMAL_MAX_LOT, Math.round(steps * LOT_STEP * 100) / 100);
  if (lot < MIN_LOT) return null;
  return { lot, riskUsd: Math.round(lot * perLot * 100) / 100 };
}

/**
 * The broker price for a dollar profit after the spread, from entry in the trade's direction: the move that
 * earns usd on this lot, plus the spread paid to get out.
 */
export function priceForUsdProfit(args: {
  entry: number;
  direction: "BUY" | "SELL";
  usd: number;
  lot: number;
  market: string;
  spread: number;
  /** Dollars per unit of the profit currency (quoteToUsd); needed for markets that don't pay in dollars. */
  quoteUsd?: number;
}): number {
  const contract = CONTRACT_SIZE[args.market];
  const q = args.quoteUsd ?? (quoteCurrency(args.market) === "USD" ? 1 : NaN);
  if (!contract || !(args.lot > 0) || !(q > 0)) return NaN;
  const move = args.usd / (args.lot * contract * q) + args.spread;
  return args.direction === "BUY" ? args.entry + move : args.entry - move;
}

/**
 * The take profit, pushed out to at least the stop's distance from the entry (reward never smaller than risk;
 * the Boss, 2026-12-03). A take profit already further out is kept. Pure.
 */
export function tpAtLeastStop(a: {
  entry: number;
  direction: "BUY" | "SELL";
  tp: number;
  stopDistance: number;
}): number {
  const side = a.direction === "BUY" ? 1 : -1;
  if (!(a.stopDistance > 0)) return a.tp;
  const floor = a.entry + side * a.stopDistance;
  if (!Number.isFinite(a.tp)) return floor;
  return side * (a.tp - floor) >= 0 ? a.tp : floor;
}

/** Dollars at risk on open trades: each one's stop distance (with the spread) times its lot. */
export function openRiskOf(
  trades: { market: string; volume: number; entry: number; stop: number }[],
  spreads: Record<string, number>,
  mids: Record<string, number> = {},
): number {
  let total = 0;
  for (const t of trades) {
    const spread = spreads[t.market] ?? 0;
    const per = riskPerLotUsd(
      t.market,
      Math.abs(t.entry - t.stop),
      spread,
      quoteToUsd(t.market, t.entry, mids),
    );
    if (Number.isFinite(per)) total += per * t.volume;
  }
  return Math.round(total * 100) / 100;
}

/**
 * Whether Vantage's own contract size for a market matches the one the sizing uses. Within 0.5%. Pure.
 * An unknown broker value never matches, so an unconfirmed market is not traded.
 */
export function contractMatches(market: string, brokerContractSize: unknown): boolean {
  const ours = CONTRACT_SIZE[market];
  const theirs = Number(brokerContractSize);
  if (!ours || !Number.isFinite(theirs) || theirs <= 0) return false;
  return Math.abs(theirs - ours) / ours <= 0.005;
}

/** Hold time (the Boss, 2026-12-01): a trade open this many minutes is closed at market. 0 means no limit. Pure. */
export function holdExpired(
  openedAt: string | null | undefined,
  now: number,
  holdMin: number,
): boolean {
  if (!(holdMin > 0) || !openedAt) return false;
  const t = Date.parse(openedAt);
  return Number.isFinite(t) && now - t >= holdMin * 60_000;
}

/** Max trades (the Boss, 2026-12-01): steps of 5, from 5 up to 20. Pure. */
export function nextMaxOpen(current: number, step: number): number {
  const cur = Number.isFinite(current) ? current : 5;
  const next = Math.round((cur + step) / 5) * 5;
  return Math.min(20, Math.max(5, next));
}

/** Flood mode's per-market cap: trades open or pending in one market. Pure. */
export const FLOOD_PER_MARKET = 2;
export function floodMarketRoom(openInMarket: number, market = ""): boolean {
  // No cap on bitcoin and gold (the Boss, 2026-12-02: "remove limit of 2 for BTC and gold").
  if (market === "BTCUSD" || market === "XAUUSD") return true;
  return openInMarket < FLOOD_PER_MARKET;
}

/**
 * Whether a waiting order's entry is close enough to the broker's price to fill: within four stop
 * distances, or 0.6% of the price, whichever is wider (the Boss, 2026-12-01). Pure.
 */
export function entryNearPrice(entry: number, price: number, stopDistance: number): boolean {
  if (!(entry > 0) || !(price > 0)) return true;
  const room = Math.max(4 * Math.abs(stopDistance), price * 0.006);
  return Math.abs(entry - price) <= room;
}
