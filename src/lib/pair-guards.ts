// Guards for the cross pairs on the Boss's MT5 account (the Boss, 2026-12-02, after ten losses in a row on the
// new crosses: opened in quiet Asian hours, the same bet several times over, wide spreads on the exotics,
// bigger lots from the Aim low band). Gold and bitcoin aren't affected. Pure and browser-safe.

/** Crypto markets (they trade around the clock). Pure. */
export function isCrypto(market: string): boolean {
  return /^(BTC|ETH|SOL|XRP|BNB|ADA|DOT|LTC|TRX)USD$/.test(market.toUpperCase());
}

/** Markets these guards leave alone. */
export const GUARD_FREE = new Set(["XAUUSD", "BTCUSD"]);

/** New cross trades only open between these UK hours (London open to New York's afternoon). */
export const CROSS_OPEN_FROM_UK = 7;
export const CROSS_OPEN_UNTIL_UK = 22;
/** A trade isn't placed when the spread is more than this share of its stop distance. */
export const MAX_SPREAD_SHARE = 0.15;
/** With Aim low on, the band's lot is capped here unless the large band is picked. */
export const AIM_LOT_CAP = 0.05;

/** The hour in the UK (0-23) at a moment. Pure. */
export function ukHour(now: number): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date(now)),
  );
}

/** Whether a new trade on this market may open now (crosses: London and New York hours only). Pure. */
export function crossSessionOpen(market: string, now: number): boolean {
  if (GUARD_FREE.has(market)) return true;
  // Crypto trades all week, day and night (the Boss, 2026-12-05: never stop trading at the weekend).
  if (isCrypto(market)) return true;
  const h = ukHour(now);
  return h >= CROSS_OPEN_FROM_UK && h < CROSS_OPEN_UNTIL_UK;
}

/** The currencies a trade is long and short, for six-letter pairs (gold crosses too). Null for others. Pure. */
export function exposure(
  market: string,
  direction: "BUY" | "SELL",
): { long: string; short: string } | null {
  const m = market.toUpperCase();
  if (!/^[A-Z]{6}$/.test(m)) return null;
  const base = m.slice(0, 3);
  const quote = m.slice(3);
  return direction === "BUY" ? { long: base, short: quote } : { long: quote, short: base };
}

/**
 * Why a new cross trade would double up on what's already open, or null: the same pair already open, or the
 * same bet on a currency (e.g. a EUR/AUD sell while a GBP/AUD sell is open: both long AUD). US dollar sides
 * don't count as a clash on their own (most pairs have one). Pure.
 */
export function doublesUp(
  next: { market: string; direction: "BUY" | "SELL" },
  open: { market: string; direction: "BUY" | "SELL" }[],
  /**
   * The other way on this pair is allowed: a hedge against the open trade (the Boss, 2026-12-03), or a waiting
   * limit order on the other side of the market (the Boss, 2026-12-05: "buy and sell limits on both sides").
   */
  hedge = false,
): string | null {
  if (GUARD_FREE.has(next.market)) return null;
  if (hedge)
    open = open.filter((o) => !(o.market === next.market && o.direction !== next.direction));
  if (open.some((o) => o.market === next.market)) return `a ${next.market} trade is already open`;
  const n = exposure(next.market, next.direction);
  if (!n) return null;
  for (const o of open) {
    if (GUARD_FREE.has(o.market)) continue;
    const e = exposure(o.market, o.direction);
    if (!e) continue;
    for (const side of ["long", "short"] as const) {
      const ccy = n[side];
      if (ccy !== "USD" && e[side] === ccy)
        return `${o.market} ${o.direction} already makes the same bet on ${ccy}`;
    }
  }
  return null;
}

/** Whether the spread eats too much of the stop (crosses only). Pure. */
export function spreadTooWide(market: string, spread: number, stopDistance: number): boolean {
  if (GUARD_FREE.has(market)) return false;
  if (!(spread > 0) || !(stopDistance > 0)) return false;
  return spread / stopDistance > MAX_SPREAD_SHARE;
}

/** The Aim low band lot, capped at AIM_LOT_CAP unless the large band is picked. Pure. */
export function aimBandLot(bandLot: number, band: string): number {
  return band === "large" ? bandLot : Math.min(bandLot, AIM_LOT_CAP);
}
