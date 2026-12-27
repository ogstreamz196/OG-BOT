// Vantage's own candles for a market, read through the hub's MetaApi function (read only). Server only.
// Returns [] when the hub or MetaApi doesn't answer, so the candle chain falls through to the next source.

import { hubFunction, hubMetaApiSet } from "./ai-keys.server";
import { localMt5 } from "./local-mt5";
import { BROKER_BACKOFF_MS, brokerMarketShut, parseCandles } from "./broker-candles";

export const BROKER_SOURCE = "Vantage";

// After MetaApi answers 429 (too many candle reads), this server stops asking for a minute. The chain falls
// through to its next candle source meanwhile.
let restUntil = 0;

/** Recent candles for one MT5 symbol and timeframe (1m, 5m, 15m, 1h, 1d), oldest first. Never throws. */
export async function brokerCandles(
  symbol: string,
  timeframe: string,
  limit: number,
): Promise<{ t: number; o: number; h: number; l: number; c: number; v: number }[]> {
  try {
    // The Boss's own MT5 on the PC first (signal plan step 2): the same Vantage candles, no MetaApi call.
    const local = localMt5();
    if (local) {
      const mine = await local.candles(symbol, timeframe, limit).catch(() => []);
      if (mine.length) return mine;
    }
    if (!hubMetaApiSet()) return [];
    // Signals off and nothing live: no cloud reads from the PC's timers (signals-off.ts).
    if (await (await import("./signals-off.server")).engineIsQuiet()) return [];
    const now = Date.now();
    if (now < restUntil || brokerMarketShut(symbol, now)) return [];
    const r = await hubFunction<unknown>(
      "ogstreamz-metaapi",
      {
        method: "GET",
        path: `/historical-market-data/symbols/${symbol}/timeframes/${timeframe}/candles`,
        query: { limit: String(Math.min(1000, Math.max(1, Math.floor(limit)))) },
      },
      15_000,
    );
    if (r?.status === 429) restUntil = Date.now() + BROKER_BACKOFF_MS;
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
