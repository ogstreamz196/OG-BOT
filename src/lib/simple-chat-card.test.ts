import { describe, expect, it } from "vitest";
import { simpleChatCard } from "./trade-signal-tracker.server";

const row = {
  direction: "SELL" as const,
  label: "💱 GBP/USD",
  timeframe: "5m",
  entry: 1.30142,
  stop: 1.3032700000000002,
  tp1: 1.29587,
  decimals: 5,
  feeds: {} as never,
};
const now = Date.parse("2026-12-01T15:20:00Z");

describe("simpleChatCard (signals chat, entry / TP / SL)", () => {
  it("a pending order: entry, TP, SL and the price now", () => {
    expect(simpleChatCard(row, "pending", 1.3005, now)).toBe(
      "🔴 SELL 💱 GBP/USD · 5M\n📍 Entry 1.30142\n🎯 TP 1.29587\n🛑 SL 1.30327\n\n⏳ Pending · now 1.30050 · 15:20",
    );
  });
  it("shows where the stop is once it has trailed", () => {
    const trailed = {
      ...row,
      direction: "BUY" as const,
      feeds: { trail: { risk: 1, stop: 1.302 } } as never,
    };
    const card = simpleChatCard(trailed, "open", 1.31, now);
    expect(card).toContain("🟢 BUY");
    expect(card).toContain("🛑 SL 1.30200");
    expect(card).toContain("✅ In the trade · now 1.31000");
  });
});

describe("simpleChatCard with a following take profit", () => {
  it("shows the take profit it's heading for now", () => {
    const r = {
      ...row,
      tp3: 1.29,
      feeds: { trail: { risk: 1, stop: 1.3, follow: true } } as never,
    };
    expect(simpleChatCard(r, "open", 1.296, now)).toContain("🎯 TP 1.29000");
  });
});
