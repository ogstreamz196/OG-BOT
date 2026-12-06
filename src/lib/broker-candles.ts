// Candles from Vantage through MetaApi's historical market data (read only, through the hub).
// Pure and browser-safe: the parser checks each bar and never trusts the broker's order or types.

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  tickVolume: number;
};

/** Parses MetaApi's candle list. Drops any bar with a missing or impossible number, sorts by time, keeps one bar per time. */
export function parseCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const byTime = new Map<number, Candle>();
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const x = r as Record<string, unknown>;
    const time = typeof x.time === "string" ? Date.parse(x.time) : NaN;
    const open = Number(x.open);
    const high = Number(x.high);
    const low = Number(x.low);
    const close = Number(x.close);
    const tickVolume = Number(x.tickVolume ?? 0);
    if (!Number.isFinite(time)) continue;
    if (![open, high, low, close].every((v) => Number.isFinite(v) && v > 0)) continue;
    if (high < low || high < Math.max(open, close) || low > Math.min(open, close)) continue;
    byTime.set(time, {
      time,
      open,
      high,
      low,
      close,
      tickVolume: Number.isFinite(tickVolume) && tickVolume >= 0 ? tickVolume : 0,
    });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

/** Crypto tickers Vantage keeps open at the weekend. */
const CRYPTO_RE = /^(BTC|ETH|SOL|XRP|BNB|ADA|DOT|LTC|TRX|DOGE|LINK|AVAX|BCH|XLM)/;

/**
 * True while a broker symbol's market is shut for the weekend (Friday 22:00 to Sunday 22:00 UTC) and it isn't
 * crypto, so its candles can't have moved and asking MetaApi for them only uses up its allowance. The broker's
 * suffixes (".", "+", "-ECN") are ignored. Pure.
 */
export function brokerMarketShut(symbol: string, now: number): boolean {
  if (CRYPTO_RE.test(symbol.toUpperCase().replace(/[^A-Z]/g, ""))) return false;
  const d = new Date(now);
  const day = d.getUTCDay();
  const h = d.getUTCHours();
  return (day === 5 && h >= 22) || day === 6 || (day === 0 && h < 22);
}

/** How long candle reads rest after MetaApi says it's busy (429). */
export const BROKER_BACKOFF_MS = 60_000;
