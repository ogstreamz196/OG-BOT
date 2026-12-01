import { describe, expect, it } from "vitest";
import { marketCard, nearEntry, shiftLevels, shiftLine } from "./signal-entry";

const pullback = {
  direction: "BUY" as const,
  entry: 3639.41,
  entryType: "limit" as const,
  stop: 3630.99,
  targets: [3647.83],
};

describe("waiting entries go in at market once price is close (the Boss, 2026-12-01)", () => {
  it("waits while price is away, goes in when it's within a quarter of the stop", () => {
    expect(nearEntry(pullback, 3647.78)).toBe(false); // the screenshot: $8 above a $8.42 stop
    expect(nearEntry(pullback, 3641)).toBe(true);
    expect(nearEntry(pullback, 3637.5)).toBe(true);
    expect(nearEntry(pullback, 3630)).toBe(false); // past the stop
    expect(nearEntry({ ...pullback, entryType: "market" }, 1)).toBe(true);
  });
  it("moves the stop and targets with the entry", () => {
    const m = shiftLevels(pullback, 3640.41);
    expect(m.entryType).toBe("market");
    expect(m.stop).toBeCloseTo(3631.99);
    expect(m.targets![0]).toBeCloseTo(3648.83);
  });
  it("rewrites the card: going in now, the levels moved, money left alone", () => {
    const card = [
      "🟢 I'm gonna buy 🥇 XAU/USD at 3639.41 on a pullback",
      "🛑 My stop loss will be 3630.99 · −$8.42",
      "🎯 Open take profit · trailing my stop once it's 3647.83 (max 3664.67)",
      "⏱ 15M · 💪 87%",
    ].join("\n");
    expect(marketCard(card, 3639.41, 3640.41, 2).split("\n")).toEqual([
      "🟢 I'm gonna buy 🥇 XAU/USD now at 3640.41",
      "🛑 My stop loss will be 3631.99 · −$8.42",
      "🎯 Open take profit · trailing my stop once it's 3648.83 (max 3665.67)",
      "⏱ 15M · 💪 87%",
    ]);
    expect(shiftLine("🎯 I'll take profit at 91,250.0", 100, 1)).toBe(
      "🎯 I'll take profit at 91,350.0",
    );
  });
});
