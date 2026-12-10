import { describe, expect, it } from "vitest";
import { learnedMinStopSpreads, type StopResult } from "./stop-learning";

const rows = (n: number, stopSpreads: number, winEvery: number): StopResult[] =>
  Array.from({ length: n }, (_, i) => ({ market: "XAUUSD", stopSpreads, profit: i % winEvery === 0 ? 5 : -4 }));

describe("learned minimum stops (the Boss, 2026-12-10)", () => {
  it("widens gold's stop when close stops keep losing and wider ones win more", () => {
    // Under 6 spreads: 1 in 3 wins (33%); 6+ spreads: 1 in 2 (50%).
    const r = [...rows(30, 5.5, 3), ...rows(30, 7, 2)];
    expect(learnedMinStopSpreads(r, "XAUUSD")).toBe(6);
  });
  it("keeps the built-in minimum without enough trades or without a real difference", () => {
    expect(learnedMinStopSpreads([...rows(5, 4.5, 3), ...rows(30, 7, 2)], "XAUUSD")).toBeNull();
    expect(learnedMinStopSpreads([...rows(30, 4.5, 2), ...rows(30, 7, 2)], "XAUUSD")).toBeNull();
    expect(learnedMinStopSpreads([...rows(30, 4.5, 3), ...rows(30, 7, 3)], "XAUUSD")).toBeNull();
  });
});

describe("stacking cap (the Boss, 2026-12-10)", () => {
  it("lets two trades the same way through in 10 minutes, not a third", async () => {
    const { stackFull } = await import("./stop-learning");
    expect(stackFull(0)).toBe(false);
    expect(stackFull(1)).toBe(false);
    expect(stackFull(2)).toBe(true);
  });
});
