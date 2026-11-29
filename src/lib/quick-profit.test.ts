import { describe, expect, it } from "vitest";
import { inProfitAfterSpread, quickProfitMode } from "./copy-mirror.server";

describe("quick-profit mode (safety stop off)", () => {
  it("is on only when the safety stop is explicitly off", () => {
    expect(quickProfitMode({ useBrokerStop: false })).toBe(true);
    expect(quickProfitMode({ useBrokerStop: true })).toBe(false);
    expect(quickProfitMode({})).toBe(false);
  });

  it("banks only once in profit after the spread: a buy on the bid, a sell on the ask", () => {
    // Mid 100.4, half spread 0.3: the bid is 100.1, above a 100 entry.
    expect(inProfitAfterSpread("BUY", 100, 100.4, 0.3)).toBe(true);
    // Mid 100.2: the bid 99.9 is still under the entry.
    expect(inProfitAfterSpread("BUY", 100, 100.2, 0.3)).toBe(false);
    expect(inProfitAfterSpread("SELL", 100, 99.6, 0.3)).toBe(true);
    expect(inProfitAfterSpread("SELL", 100, 99.8, 0.3)).toBe(false);
    expect(inProfitAfterSpread("BUY", 100, NaN, 0.3)).toBe(false);
  });
});
