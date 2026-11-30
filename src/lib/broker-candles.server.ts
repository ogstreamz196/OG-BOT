// Vantage's own candles for a market, read through the hub's MetaApi function (read only). Server only.
// Returns [] when the hub or MetaApi doesn't answer, so the candle chain falls through to the next source.

import { hubFunction, hubMetaApiSet } from "./ai-keys.server";
import { parseCandles } from "./broker-candles";

export const BROKER_SOURCE = "Vantage";

/** Recent candles for one MT5 symbol and timeframe (1m, 5m, 15m, 1h, 1d), oldest first. Never throws. */
export async function brokerCandles(
  symbol: string,
  timeframe: string,
  limit: number,
): Promise<{ t: number; o: number; h: number; l: number; c: number; v: number }[]> {
  try {
    if (!hubMetaApiSet()) return [];
    const r = await hubFunction<unknown>(
      "ogstreamz-metaapi",
      {
        method: "GET",
        path: `/historical-market-data/symbols/${symbol}/timeframes/${timeframe}/candles`,
        query: { limit: String(Math.min(1000, Math.max(1, Math.floor(limit)))) },
      },
      15_000,
    );
    if (!r || r.status < 200 || r.status >= 300) return [];
    return parseCandles(r.data).map((c) => ({
      t: c.time,
      o: c.open,
      h: c.high,
      l: c.low,
      c: c.close,
      v: c.tickVolume,
    }));
  } catch {
    return [];
  }
}
