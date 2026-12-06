// Gemini's public market data as a candle source beside Binance (pure, tested; no key needed).
// Gemini returns rows as [time ms, open, high, low, close, volume], newest first.
import type { Candle } from "./trade-signal";

export const GEMINI_HOST = "https://api.gemini.com";

/** Our timeframes to Gemini's names (Gemini has 1m, 5m, 15m, 30m, 1hr, 6hr and 1day). */
export const GEMINI_FRAMES: Record<string, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1hr", "1d": "1day" };

/** Binance pair to Gemini's symbol: BTCUSDT becomes btcusd. Only USDT pairs have a Gemini match here. */
export function geminiSymbol(binance: string | undefined): string | null {
  if (!binance || !/USDT$/.test(binance)) return null;
  return binance.slice(0, -4).toLowerCase() + "usd";
}

export function geminiCandlesUrl(symbol: string, interval: string): string | null {
  const frame = GEMINI_FRAMES[interval];
  return frame ? `${GEMINI_HOST}/v2/candles/${symbol}/${frame}` : null;
}

/** Parses Gemini's rows into candles, oldest first, keeping only the newest `limit`. Bad rows are dropped. */
export function parseGeminiCandles(rows: unknown, limit: number): Candle[] {
  if (!Array.isArray(rows)) return [];
  const out: Candle[] = [];
  for (const r of rows) {
    if (!Array.isArray(r) || r.length < 6) continue;
    const [t, o, h, l, c, v] = r.map((x) => Number(x));
    if (![t, o, h, l, c].every((n) => Number.isFinite(n) && n > 0)) continue;
    out.push({ t: t!, o: o!, h: h!, l: l!, c: c!, v: Number.isFinite(v!) ? v! : 0 });
  }
  out.sort((a, b) => a.t - b.t);
  return out.slice(-limit);
}
