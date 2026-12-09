import { afterEach, describe, expect, it } from "vitest";
import {
  localMt5,
  parseLocalCandles,
  parseLocalQuote,
  parseLocalSymbols,
  serverOffsetSec,
  setLocalMt5,
} from "./local-mt5";

describe("local MT5", () => {
  afterEach(() => setLocalMt5(null));
  it("reads quotes and drops nonsense", () => {
    expect(parseLocalQuote({ bid: 2650.1, ask: 2650.45, time: 5 })).toEqual({
      bid: 2650.1,
      ask: 2650.45,
      time: 5,
    });
    expect(parseLocalQuote({ bid: 0, ask: 1 })).toBeNull();
    expect(parseLocalQuote({ bid: 2, ask: 1 })).toBeNull();
    expect(parseLocalQuote({ bid: 100, ask: 103 })).toBeNull();
    expect(parseLocalQuote(null)).toBeNull();
  });
  it("reads candles sorted, one per time", () => {
    const c = parseLocalCandles({
      rates: [
        [120000, 2, 3, 1, 2.5, 10],
        [60000, 1, 2, 0.5, 1.5, 4],
        [60000, 1, 2, 0.5, 1.6, 5],
        [180000, 2, 1, 3, 2, 1],
        "x",
      ],
    });
    expect(c.map((x) => x.t)).toEqual([60000, 120000]);
    expect(c[0].c).toBe(1.6);
    expect(parseLocalCandles({})).toEqual([]);
  });
  it("reads symbols", () => {
    expect(
      parseLocalSymbols({
        symbols: [
          {
            name: "XAUUSD",
            path: "Metals\\XAUUSD",
            digits: 2,
            contract: 100,
            mode: 4,
            desc: "Gold",
          },
          {},
        ],
      }),
    ).toEqual([
      {
        name: "XAUUSD",
        path: "Metals\\XAUUSD",
        digits: 2,
        contract: 100,
        tradeMode: 4,
        description: "Gold",
      },
    ]);
  });
  it("finds the broker's clock offset", () => {
    expect(serverOffsetSec(1_000_000 + 7200 + 3, 1_000_000)).toBe(7200);
    expect(serverOffsetSec(1_000_000 + 10800 - 40, 1_000_000)).toBe(10800);
  });
  it("registers and clears the source", () => {
    expect(localMt5()).toBeNull();
    const src = { quote: async () => null, candles: async () => [], symbols: async () => [] };
    setLocalMt5(src);
    expect(localMt5()).toBe(src);
  });
});
