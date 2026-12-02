import { describe, expect, it } from "vitest";
import { isManualPosition, manualReview, manualTrailStop } from "./manual-trades.server";

describe("each signal reviews every manual trade in profit", () => {
  const base = {
    direction: "BUY" as const,
    signalDirection: "BUY" as const,
    price: 100,
    signalStopDistance: 2,
    stop: 0,
  };
  it("on the signal's pair: same way reopens with the signal's stop, the other way banks", () => {
    expect(manualReview({ ...base, sameMarket: true })).toEqual({ action: "reopen", stop: 98 });
    expect(manualReview({ ...base, sameMarket: true, signalDirection: "SELL" })).toEqual({
      action: "bank",
    });
  });
  it("on any other pair: reopens, keeping its stop while it's behind the price", () => {
    expect(manualReview({ ...base, sameMarket: false, signalDirection: "SELL", stop: 99 })).toEqual({
      action: "reopen",
      stop: 99,
    });
    expect(manualReview({ ...base, sameMarket: false, stop: 101 })).toEqual({
      action: "reopen",
      stop: null,
    });
    expect(manualReview({ ...base, sameMarket: false, direction: "SELL", stop: 101 })).toEqual({
      action: "reopen",
      stop: 101,
    });
  });
});
import { groupShows } from "./signal-broadcast.server";

describe("manual trades trail like the bot's own", () => {
  const base = { direction: "BUY" as const, entry: 100, spread: 0.1, stop: 0 };
  it("waits until the gain covers the spread", () => {
    expect(manualTrailStop({ ...base, price: 100.3 })).toBeNull();
  });
  it("moves the stop past the entry, then keeps half the gain", () => {
    expect(manualTrailStop({ ...base, price: 100.5 })).toBeCloseTo(100.1);
    expect(manualTrailStop({ ...base, price: 102 })).toBeCloseTo(101);
  });
  it("never goes backwards", () => {
    expect(manualTrailStop({ ...base, price: 102, stop: 101.2 })).toBeNull();
  });
  it("works for sells", () => {
    expect(manualTrailStop({ ...base, direction: "SELL", price: 98 })).toBeCloseTo(99);
  });
  it("tells the Boss's trades from the bot's", () => {
    const bot = new Set(["7"]);
    expect(isManualPosition({ id: "7" }, bot)).toBe(false);
    expect(isManualPosition({ id: "8", comment: "OG B0T" }, bot)).toBe(false);
    expect(isManualPosition({ id: "9" }, bot)).toBe(true);
    expect(isManualPosition({ id: "10", comment: "OG B0T (manual)" }, bot)).toBe(true);
  });
});

describe("the group only sees active trades", () => {
  it("posts filled trades, never limit orders or turned-down setups", () => {
    expect(groupShows("opened")).toBe("entered");
    expect(groupShows("pending order placed")).toBe("no");
    expect(groupShows("skipped: under 70%")).toBe("no");
    expect(groupShows("failed: x")).toBe("no");
    expect(groupShows("skipped: switched off")).toBe("as_signal");
    expect(groupShows(undefined)).toBe("as_signal");
  });
});

describe("the posted card says the trade is in", () => {
  it("turns the plan into the done tense", async () => {
    const { journalCard } = await import("./trade-signal-tracker.server");
    const text = journalCard(
      "🟢 I'm gonna buy XAUUSD now at 4,200.50\n🛑 My stop loss will be 4,195.00\n🎯 I'll take profit at 4,210.00",
      [],
      null,
      true,
    );
    expect(text).toContain("🟢 I've bought XAUUSD at 4,200.50");
    expect(text).toContain("🛑 My stop loss is 4,195.00");
    expect(text).not.toMatch(/gonna/);
  });
});
