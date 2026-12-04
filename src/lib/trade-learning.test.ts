import { describe, expect, it } from "vitest";
import {
  LEARN_MIN_TRADES,
  learnedLotCap,
  learnedLotShare,
  stopTooTight,
} from "./trade-learning";

describe("stopTooTight", () => {
  it("flags a gold stop under 5 spreads", () => {
    expect(stopTooTight(0.41, 0.46, 5)).toBe(true);
    expect(stopTooTight(2.3, 0.46, 5)).toBe(false);
    expect(stopTooTight(2.29, 0.46, 5)).toBe(true);
  });
  it("never blocks without a known spread", () => {
    expect(stopTooTight(0.1, 0, 5)).toBe(false);
    expect(stopTooTight(0.1, Number.NaN, 5)).toBe(false);
  });
});

describe("learnedLotShare", () => {
  it("needs enough trades", () => {
    expect(learnedLotShare(Array(LEARN_MIN_TRADES - 1).fill(5))).toBeNull();
  });
  it("puts a losing side at the bottom", () => {
    // 6 wins of 10 but a net loss (gold buys: small wins, big losses)
    expect(learnedLotShare([5, 5, 5, 5, 5, 5, -10, -10, -10, -10])).toBe(0);
  });
  it("scales with the win rate when in profit", () => {
    expect(learnedLotShare([...Array(7).fill(3), ...Array(3).fill(-1)])).toBe(1);
    const mid = learnedLotShare([...Array(6).fill(3), ...Array(4).fill(-1)])!;
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(0.7);
    expect(learnedLotShare([...Array(4).fill(10), ...Array(6).fill(-1)])).toBe(0);
  });
  it("only looks at the latest window", () => {
    const xs = [...Array(30).fill(2), ...Array(50).fill(-100)];
    expect(learnedLotShare(xs)).toBe(1);
  });
});

describe("learnedLotCap", () => {
  it("stays inside the range", () => {
    expect(learnedLotCap(0.01, 0.05, 0)).toBe(0.01);
    expect(learnedLotCap(0.01, 0.05, 1)).toBe(0.05);
    expect(learnedLotCap(0.01, 0.05, 0.5)).toBe(0.03);
    expect(learnedLotCap(0.05, 0.15, 2)).toBe(0.15);
  });
});
