import { describe, expect, it } from "vitest";
import {
  inProfitAfterSpread,
  quickProfitMode,
  REBATE_GOLD_MIN_BALANCE,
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

  it("trails at once: the stop a spread past the entry, once two spreads in profit at the close price", () => {
    // Spread 0.6 (half 0.3). A buy closes on the bid: mid 101.5 → bid 101.2, +1.2 = two spreads.
    expect(rebateTrailStart("BUY", 100, 101.5, 0.3)).toBeCloseTo(100.6, 9);
    // Not far enough yet: no stop moves.
    expect(rebateTrailStart("BUY", 100, 101.2, 0.3)).toBeNull();
    // A sell closes on the ask: mid 98.5 → ask 98.8, +1.2.
    expect(rebateTrailStart("SELL", 100, 98.5, 0.3)).toBeCloseTo(99.4, 9);
    // The stop is always a win after the spread.
    const s = rebateTrailStart("BUY", 100, 105, 0.3)!;
    expect(s - 0.3).toBeGreaterThan(100);
    expect(rebateTrailStart("BUY", 100, NaN, 0.3)).toBeNull();
  });

  it("bitcoin always; gold only with a balance over $300", () => {
    expect(REBATE_GOLD_MIN_BALANCE).toBe(300);
    expect(rebateAllowed("BTCUSD", null)).toBe(true);
    expect(rebateAllowed("XAUUSD", 300)).toBe(false);
    expect(rebateAllowed("XAUUSD", 300.01)).toBe(true);
    expect(rebateAllowed("XAUUSD", null)).toBe(false);
  });
});
