import { describe, expect, it } from "vitest";
import { tightenToTrend, trendTightRoom } from "./trend-tight";

const buy = {
  direction: "BUY" as const,
  entry: 100,
  stop: 98,
  targets: [103, 104, 106] as [number, number, number],
  decimals: 2,
  feeds: {},
};

describe("trend follow with a tight stop (the Boss, 2026-12-02)", () => {
  it("only with the bigger trend", () => {
    expect(tightenToTrend(buy, "bearish")).toBeNull();
    expect(tightenToTrend(buy, "ranging")).toBeNull();
    expect(tightenToTrend(buy, null)).toBeNull();
    expect(tightenToTrend({ ...buy, feeds: { bias: true } }, "bullish")).toBeNull();
  });
  it("stop at half the risk, one target at 1.5x", () => {
    const t = tightenToTrend(buy, "bullish")!;
    expect(t.stop).toBe(99);
    expect(t.targets).toEqual([101.5, 101.5, 101.5]);
    expect(t.feeds).toMatchObject({ trendTight: true });
    const s = tightenToTrend(
      { ...buy, direction: "SELL" as const, stop: 102, targets: [97, 96, 94] },
      "bearish",
    )!;
    expect([s.stop, s.targets[0]]).toEqual([101, 98.5]);
  });
  it("one trend-follow trade per market at a time", () => {
    expect(trendTightRoom([])).toBe(true);
    expect(trendTightRoom([{ trendTight: true }])).toBe(false);
  });
});
