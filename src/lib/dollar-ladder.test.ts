import { describe, expect, it } from "vitest";
import { dollarLadder, priceForProfit } from "./dollar-ladder";

// Gold, 0.02 lot: $2 per $1 of price (0.02 x 100 oz).
const buy = { direction: "BUY" as const, entry: 3600, perDollarMove: 2 };

describe("$5 mode ladder (the Boss, 2026-12-02)", () => {
  it("aims for $5", () => {
    expect(priceForProfit(buy, 5)).toBe(3602.5);
  });
  it("does nothing up to $3", () => {
    expect(dollarLadder({ ...buy, profit: 2.9, stop: 3595, tp: 3602.5 })).toBeNull();
  });
  it("above $3 the stop locks $1", () => {
    expect(dollarLadder({ ...buy, profit: 3.2, stop: 3595, tp: 3602.5 })).toEqual({
      stop: 3600.5,
      tp: null,
    });
  });
  it("from $4 the stop locks $4 and the take profit moves ahead", () => {
    expect(dollarLadder({ ...buy, profit: 4.2, stop: 3600.5, tp: 3602.5 })).toEqual({
      stop: 3602,
      tp: 3602.85,
    });
  });
  it("then trails: $1 behind, $1.50 ahead, never back", () => {
    expect(dollarLadder({ ...buy, profit: 7, stop: 3602, tp: 3602.85 })).toEqual({
      stop: 3603,
      tp: 3604.25,
    });
    expect(dollarLadder({ ...buy, profit: 5.5, stop: 3603, tp: 3604.25 })).toBeNull();
  });
  it("works for a sell", () => {
    const sell = { direction: "SELL" as const, entry: 3600, perDollarMove: 2 };
    expect(dollarLadder({ ...sell, profit: 3.5, stop: 3605, tp: 3597.5 })).toEqual({
      stop: 3599.5,
      tp: null,
    });
  });
});
