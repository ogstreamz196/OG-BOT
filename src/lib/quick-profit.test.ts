import { describe, expect, it } from "vitest";
import {
  inProfitAfterSpread,
  quickProfitMode,
  rebateAllowed,
  rebateTrailStart,
} from "./copy-mirror.server";

describe("rebate mode (the old safety stop switch, off)", () => {
  it("is on only when the switch is explicitly off", () => {
    expect(quickProfitMode({ useBrokerStop: false })).toBe(true);
    expect(quickProfitMode({ useBrokerStop: true })).toBe(false);
    expect(quickProfitMode({})).toBe(false);
  });

  it("in profit after the spread: a buy on the bid, a sell on the ask", () => {
    expect(inProfitAfterSpread("BUY", 100, 100.4, 0.3)).toBe(true);
    expect(inProfitAfterSpread("BUY", 100, 100.2, 0.3)).toBe(false);
    expect(inProfitAfterSpread("SELL", 100, 99.6, 0.3)).toBe(true);
    expect(inProfitAfterSpread("SELL", 100, 99.8, 0.3)).toBe(false);
  });

  it("trails: the stop a spread past the entry, with four spreads of room behind the close price", () => {
    // Spread 0.6 (half 0.3). A buy closes on the bid: mid 103.3 → bid 103.0, +3.0 = five spreads,
    // so the stop at 100.6 sits four spreads behind the bid.
    expect(rebateTrailStart("BUY", 100, 103.3, 0.3)).toBeCloseTo(100.6, 9);
    // Not far enough yet (under four spreads of room): no stop moves.
    expect(rebateTrailStart("BUY", 100, 103.2, 0.3)).toBeNull();
    // A sell closes on the ask: mid 96.7 → ask 97.0, +3.0.
    expect(rebateTrailStart("SELL", 100, 96.7, 0.3)).toBeCloseTo(99.4, 9);
    // The stop is always a win after the spread.
    const s = rebateTrailStart("BUY", 100, 105, 0.3)!;
    expect(s - 0.3).toBeGreaterThan(100);
    expect(rebateTrailStart("BUY", 100, NaN, 0.3)).toBeNull();
  });

  it("every market, gold included, with no balance rule (the Boss, 2026-11-30)", () => {
    expect(rebateAllowed("BTCUSD", null)).toBe(true);
    expect(rebateAllowed("XAUUSD", 1)).toBe(true);
    expect(rebateAllowed("XAUUSD", null)).toBe(true);
  });
});
