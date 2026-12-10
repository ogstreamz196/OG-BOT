import { describe, expect, it } from "vitest";
import { learnedScore } from "./signal-score";

describe("the signal score learns (the Boss, 2026-12-10)", () => {
  // Average win rate 20%: band 75 wins 30% (lift 1.5), band 85 wins 10% (lift 0.5).
  const bands = { 75: { wins: 60, n: 200 }, 85: { wins: 20, n: 200 }, 65: { wins: 40, n: 200 }, 90: { wins: 1, n: 5 } };
  it("lifts a band that wins more than average and lowers one that wins less", () => {
    expect(learnedScore(76, bands)).toBe(89);
    expect(learnedScore(85, bands)).toBe(68);
    expect(learnedScore(65, bands)).toBe(65);
  });
  it("keeps the raw score for a band with too few results", () => {
    expect(learnedScore(92, bands)).toBe(92);
    expect(learnedScore(70, {})).toBe(70);
  });
});
