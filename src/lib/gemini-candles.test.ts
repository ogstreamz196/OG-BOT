import { describe, expect, it } from "vitest";
import { geminiCandlesUrl, geminiSymbol, parseGeminiCandles } from "./gemini-candles";

describe("gemini candles", () => {
  it("maps Binance USDT pairs to Gemini symbols", () => {
    expect(geminiSymbol("BTCUSDT")).toBe("btcusd");
    expect(geminiSymbol("ETHUSDT")).toBe("ethusd");
    expect(geminiSymbol("PAXGUSDT")).toBe("paxgusd");
    expect(geminiSymbol("EURUSD")).toBeNull();
    expect(geminiSymbol(undefined)).toBeNull();
  });
  it("builds the timeframe URL and refuses unknown frames", () => {
    expect(geminiCandlesUrl("btcusd", "1h")).toBe("https://api.gemini.com/v2/candles/btcusd/1hr");
    expect(geminiCandlesUrl("btcusd", "1d")).toBe("https://api.gemini.com/v2/candles/btcusd/1day");
    expect(geminiCandlesUrl("btcusd", "4h")).toBeNull();
  });
  it("sorts newest-first rows oldest first, keeps the newest, drops bad rows", () => {
    const rows = [
      [3000, 3, 4, 2, 3.5, 1],
      [1000, 1, 2, 0.5, 1.5, 2],
      [2000, 2, 3, 1, 2.5, 3],
      [4000, 0, 1, 0, 1, 1], // zero open: dropped
      "junk",
      [5000, 1, 1, 1],        // too short: dropped
    ];
    const got = parseGeminiCandles(rows, 2);
    expect(got.map((c) => c.t)).toEqual([2000, 3000]);
    expect(got[1]).toEqual({ t: 3000, o: 3, h: 4, l: 2, c: 3.5, v: 1 });
  });
  it("returns nothing for a non-list reply", () => {
    expect(parseGeminiCandles({ result: "error" }, 10)).toEqual([]);
  });
});
