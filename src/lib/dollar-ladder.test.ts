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
  it("scales the ladder with the target ($10: lock +$2 above $6, trail from $8)", async () => {
    const { ladderLevels } = await import("./dollar-ladder");
    expect(ladderLevels(10)).toEqual({
      tp: 10,
      step1: 6,
      lock1: 2,
      trailFrom: 8,
      gap: 2,
      ahead: 3,
    });
    expect(ladderLevels(5)).toEqual({
      tp: 5,
      step1: 3,
      lock1: 1,
      trailFrom: 4,
      gap: 1,
      ahead: 1.5,
    });
    // A $10 target: at $7 profit the stop locks +$2 ($3600 + 2/2 = 3601).
    expect(dollarLadder({ ...buy, profit: 7, stop: 3595, tp: 3605, target: 10 })).toEqual({
      stop: 3601,
      tp: null,
    });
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
