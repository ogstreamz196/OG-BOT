import { describe, expect, it } from "vitest";
import { dollarLadder, priceForProfit } from "./dollar-ladder";

// Gold, 0.02 lot: $2 per $1 of price (0.02 x 100 oz).
const buy = { direction: "BUY" as const, entry: 3600, perDollarMove: 2 };

describe("the chase (the Boss, 2026-12-03: TP runs away, the stop follows closely)", () => {
  it("aims for the target", () => {
    expect(priceForProfit(buy, 5)).toBe(3602.5);
  });
  it("does nothing below half the target", () => {
    expect(dollarLadder({ ...buy, profit: 2.4, stop: 3595, tp: 3602.5 })).toBeNull();
  });
  it("at half way the stop locks +10% and the TP jumps a whole target ahead", () => {
    expect(dollarLadder({ ...buy, profit: 2.5, stop: 3595, tp: 3602.5 })).toEqual({
      stop: 3600.25,
      tp: 3605,
    });
  });
  it("the stop's gap closes from 40% to 20% of the target as the profit nears the old TP", async () => {
    const { trailGap } = await import("./dollar-ladder");
    expect(trailGap(2.5, 5)).toBe(2);
    expect(trailGap(3.75, 5)).toBeCloseTo(1.5);
    expect(trailGap(5, 5)).toBe(1);
    expect(trailGap(9, 5)).toBe(1);
    // At the old TP ($5) the stop locks $4 and the TP is already $5 further on.
    expect(dollarLadder({ ...buy, profit: 5, stop: 3600.25, tp: 3605 })).toEqual({
      stop: 3602,
      tp: null,
    });
  });
  it("past the old TP the TP keeps running a target ahead, the stop $1 behind, never back", () => {
    expect(dollarLadder({ ...buy, profit: 7, stop: 3602, tp: 3605 })).toEqual({
      stop: 3603,
      tp: 3606,
    });
    expect(dollarLadder({ ...buy, profit: 4, stop: 3603, tp: 3606 })).toBeNull();
  });
  it("the TP is never hit before the stop has locked profit", () => {
    // Every move from half way puts the TP a whole target past the price.
    for (const profit of [2.5, 3, 4, 5, 8, 20]) {
      const m = dollarLadder({ ...buy, profit, stop: 0, tp: 0 })!;
      expect(m.tp! - (3600 + profit / 2)).toBeGreaterThanOrEqual(2.5 - 1e-9);
      expect(m.stop!).toBeGreaterThan(3600);
    }
  });
  it("works for a sell", () => {
    const sell = { direction: "SELL" as const, entry: 3600, perDollarMove: 2 };
    expect(dollarLadder({ ...sell, profit: 2.5, stop: 3605, tp: 3597.5 })).toEqual({
      stop: 3599.75,
      tp: 3595,
    });
  });
});

describe("Aim low target, lower or higher (the Boss, 2026-12-02)", () => {
  it("steps through the targets and stops at the ends", async () => {
    const { stepAimTarget, aimTargetOf } = await import("./dollar-ladder");
    expect(stepAimTarget(5, 1)).toBe(10);
    expect(stepAimTarget(5, -1)).toBe(3);
    expect(stepAimTarget(2, -1)).toBe(2);
    expect(stepAimTarget(50, 1)).toBe(50);
    // Any target from $1 to $500 now (the lot bands move it off the list); nothing sensible means $5.
    expect(aimTargetOf(7)).toBe(7);
    expect(aimTargetOf(0)).toBe(5);
  });
  it("scales the chase with the target ($10: from $5, gap $4 closing to $2, TP $10 ahead)", async () => {
    const { ladderLevels } = await import("./dollar-ladder");
    expect(ladderLevels(10)).toEqual({
      tp: 10,
      chaseFrom: 5,
      lockMin: 1,
      gapWide: 4,
      gapTight: 2,
      ahead: 10,
    });
    expect(dollarLadder({ ...buy, profit: 4.9, stop: 3595, tp: 3605, target: 10 })).toBeNull();
  });
});

describe("the target follows the lot band by half (the Boss, 2026-12-02)", () => {
  it("doubling the lot raises the target 50%, and going back undoes it", async () => {
    const { targetForBandChange, bandTargetFactor, stepAimTarget } =
      await import("./dollar-ladder");
    expect(bandTargetFactor("small")).toBe(1);
    expect(bandTargetFactor("medium")).toBeCloseTo(2.1667, 3);
    expect(targetForBandChange(5, "small", "medium")).toBe(11);
    expect(targetForBandChange(11, "medium", "small")).toBe(5);
    expect(targetForBandChange(5, "small", "large")).toBe(27.5);
    // The target's own buttons still step from wherever the band left it.
    expect(stepAimTarget(7.5, 1)).toBe(10);
    expect(stepAimTarget(7.5, -1)).toBe(5);
  });
});

describe("the take profit follows the Telegram target (the Boss, 2026-12-02)", () => {
  it("brings an old wider TP in to the target, and leaves a matching one", async () => {
    const { tpForTarget } = await import("./dollar-ladder");
    // $1 per point: a $5 target is entry + 5.
    const o = { direction: "BUY" as const, entry: 100, perDollarMove: 1 };
    expect(tpForTarget({ ...o, tp: 110, target: 5, profit: 1 })).toBe(105);
    expect(tpForTarget({ ...o, tp: 105.1, target: 5, profit: 1 })).toBeNull();
    // A higher target moves it out again before trailing starts.
    expect(tpForTarget({ ...o, tp: 105, target: 10, profit: 1 })).toBe(110);
    // Trailing already (profit at the trail point): the ladder handles it.
    expect(tpForTarget({ ...o, tp: 110, target: 5, profit: 4 })).toBeNull();
    // Once the stop locks profit the chased TP is never pulled back to the target.
    expect(tpForTarget({ ...o, tp: 112, target: 5, profit: 1, stop: 100.5 })).toBeNull();
    expect(tpForTarget({ ...o, tp: 112, target: 5, profit: 1, stop: 97 })).toBe(105);
  });
  it("a waiting order adds the spread, sells go down", async () => {
    const { tpForTarget } = await import("./dollar-ladder");
    expect(
      tpForTarget({
        direction: "SELL",
        entry: 100,
        perDollarMove: 2,
        tp: 90,
        target: 5,
        spread: 0.5,
      }),
    ).toBe(97);
  });
});
