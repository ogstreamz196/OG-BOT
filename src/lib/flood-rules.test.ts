import { describe, expect, it } from "vitest";
import { floodCard, floodLevels, floodPicks, floodSlots } from "./flood-rules";

const plan = {
  direction: "BUY" as const,
  entry: 4000,
  stop: 3996,
  targets: [4004, 4008, 4012],
  confidencePct: 80,
};

describe("flood mode (the Boss, 2026-12-01)", () => {
  it("fills the slots left of 10 after the HFT trades", () => {
    expect(floodSlots(0, 10)).toBe(10);
    expect(floodSlots(7, 10)).toBe(3);
    expect(floodSlots(12, 10)).toBe(0);
  });
  it("halves the stop and puts the targets at 1R, 2R, 3R of it", () => {
    expect(floodLevels(plan, 2)).toMatchObject({ stop: 3998, targets: [4002, 4004, 4006] });
    expect(floodLevels({ ...plan, direction: "SELL", stop: 4004 }, 2)).toMatchObject({
      stop: 4002,
      targets: [3998, 3996, 3994],
    });
  });
  it("shows the flood levels on the card", () => {
    const card = [
      "🟢 I'm gonna buy 🥇 XAU/USD now at 4000.00",
      "🛑 My stop loss will be 3996.00",
      "🎯 Open take profit",
      "⏱ 1M · 💪 80%",
    ].join("\n");
    expect(floodCard(card, floodLevels(plan, 2), 2).split("\n").slice(1)).toEqual([
      "🛑 My stop loss will be 3998.00",
      "🎯 I'll take profit at 4002.00",
      "⏱ 1M · 💪 80% · 🌊 Flood",
    ]);
  });
  it("picks real trades at 70% or more, strongest first", () => {
    const s = (c: number, bias = false) => ({
      plan: { ...plan, confidencePct: c, feeds: bias ? { bias: true } : {} },
    });
    expect(
      floodPicks([s(72), null, s(90, true), s(65), s(88)]).map((x) => x.plan.confidencePct),
    ).toEqual([88, 72]);
  });
});

describe("the limit order book (up to 5, diversified, strongest first)", () => {
  it("one per market, a stronger signal replaces a weaker one", async () => {
    const { limitBookChoice } = await import("./flood-rules");
    const book = [
      { id: "a", market: "XAUUSD", confidence: 80 },
      { id: "b", market: "BTCUSD", confidence: 72 },
    ];
    expect(limitBookChoice(book, "EURUSD", 70)).toEqual({ place: true });
    expect(limitBookChoice(book, "XAUUSD", 78).place).toBe(false);
    expect(limitBookChoice(book, "XAUUSD", 85)).toEqual({ place: true, replace: "a" });
    const full = [
      ...book,
      { id: "c", market: "EURUSD", confidence: 75 },
      { id: "d", market: "GBPUSD", confidence: 71 },
      { id: "e", market: "XAGUSD", confidence: 90 },
    ];
    expect(limitBookChoice(full, "USOUSD", 71).place).toBe(false);
    expect(limitBookChoice(full, "USOUSD", 76)).toEqual({ place: true, replace: "d" });
  });
});
