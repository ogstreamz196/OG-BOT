import { describe, expect, it } from "vitest";
import {
  againstTrend,
  deeperLimit,
  LOSS_STREAK,
  onLosingStreak,
  STREAK_PAUSE_MS,
  trendOf,
} from "./entry-quality";
import { nearEntry } from "./signal-entry";

describe("trade with the bigger trend (the Boss, 2026-12-03)", () => {
  it("reads the card's trend arrows", () => {
    expect(trendOf(["4H ↓", "1H ↑", "15M ↑"], "1H")).toBe("up");
    expect(trendOf(["4H ↓", "1H ↑", "15M ↓"], "15M")).toBe("down");
    expect(trendOf(["1H ↔"], "1H")).toBeNull();
    expect(trendOf(undefined, "1H")).toBeNull();
  });
  it("a sell against a rising 1H and 15M is against the trend; one frame alone isn't", () => {
    expect(againstTrend("SELL", ["1H ↑", "15M ↑", "5M ↓"])).toBe(true);
    expect(againstTrend("SELL", ["1H ↑", "15M ↓", "5M ↓"])).toBe(false);
    expect(againstTrend("BUY", ["1H ↓", "15M ↓", "5M ↑"])).toBe(true);
    expect(againstTrend("BUY", ["1H ↑", "15M ↑", "5M ↑"])).toBe(false);
  });
  it("a 1-minute read uses its two higher frames", () => {
    expect(againstTrend("SELL", ["15M ↑", "5M ↑", "1M ↓"])).toBe(true);
    expect(againstTrend("SELL", ["15M ↑", "5M ↔", "1M ↓"])).toBe(false);
  });
});

describe("a side on a losing streak waits for better prices", () => {
  const now = Date.parse("2026-12-03T15:00:00Z");
  const loss = (min: number, direction = "SELL", profit = -12) => ({
    market: "BTCUSD",
    direction,
    profit,
    closedAt: now - min * 60_000,
  });
  it(`${LOSS_STREAK} losses in a row on that side, the last one recent`, () => {
    expect(onLosingStreak([loss(2), loss(5), loss(9)], "BTCUSD", "SELL", now)).toBe(true);
    // A win in between breaks it; the other side doesn't count.
    expect(onLosingStreak([loss(2), loss(5, "SELL", 4), loss(9)], "BTCUSD", "SELL", now)).toBe(
      false,
    );
    expect(onLosingStreak([loss(2), loss(5, "BUY"), loss(9)], "BTCUSD", "SELL", now)).toBe(false);
    expect(onLosingStreak([loss(2), loss(5), loss(9)], "BTCUSD", "BUY", now)).toBe(false);
    expect(onLosingStreak([loss(2), loss(5)], "BTCUSD", "SELL", now)).toBe(false);
  });
  it("ends 30 minutes after the last loss", () => {
    const old = STREAK_PAUSE_MS / 60_000 + 1;
    expect(onLosingStreak([loss(old), loss(old + 3), loss(old + 6)], "BTCUSD", "SELL", now)).toBe(
      false,
    );
  });
});

describe("the weak trade still goes out, as a limit half a stop further on", () => {
  it("a sell waits higher, with its stop and target moved too", () => {
    const sell = {
      direction: "SELL" as const,
      entry: 54000,
      stop: 54500,
      entryType: "market" as const,
      targets: [53500],
    };
    expect(deeperLimit(sell)).toEqual({
      direction: "SELL",
      entry: 54250,
      stop: 54750,
      entryType: "limit",
      targets: [53750],
    });
    // Price is at the old entry, half a stop away: it goes in MetaTrader's book, not at market.
    expect(nearEntry({ ...deeperLimit(sell), confidencePct: 87 }, 54000)).toBe(false);
  });
  it("a buy waits lower", () => {
    expect(deeperLimit({ direction: "BUY", entry: 3750, stop: 3746 })).toMatchObject({
      entry: 3748,
      stop: 3744,
      entryType: "limit",
    });
  });
});

describe("enter at the planned price (the Boss, 2026-12-03)", () => {
  it("an 87% sell limit at 55,081 no longer goes in at market $760 lower", () => {
    const plan = {
      direction: "SELL" as const,
      entry: 55081.85,
      entryType: "limit" as const,
      stop: 55081.85 + 1649.59,
      targets: [55081.85 - 1649.59],
      confidencePct: 87,
    };
    expect(nearEntry(plan, 54322.8)).toBe(false);
    expect(nearEntry(plan, 55000)).toBe(true);
  });
});

describe("bitcoin trades with its 1-hour trend only (2026-12-03)", () => {
  it("blocks bitcoin against the 1H arrow, never other markets or a flat read", async () => {
    const { blockedByTrend } = await import("./entry-quality");
    expect(blockedByTrend("BTCUSD", "SELL", ["4H ↓", "1H ↑", "15M ↓"])).toBe(true);
    expect(blockedByTrend("BTCUSD", "BUY", ["1H ↓", "15M ↑", "5M ↑"])).toBe(true);
    expect(blockedByTrend("BTCUSD", "SELL", ["1H ↓", "15M ↑"])).toBe(false);
    expect(blockedByTrend("BTCUSD", "SELL", ["1H ↔", "15M ↑"])).toBe(false);
    expect(blockedByTrend("BTCUSD", "SELL", ["15M ↑", "5M ↓", "1M ↓"])).toBe(true);
    expect(blockedByTrend("BTCUSD", "SELL", undefined)).toBe(false);
    expect(blockedByTrend("XAUUSD", "SELL", ["1H ↑", "15M ↑"])).toBe(false);
    // A Bitcoin hedge may go against the trend (the Boss, 2026-12-04).
    expect(blockedByTrend("BTCUSD", "SELL", ["4H ↓", "1H ↑", "15M ↓"], true)).toBe(false);
  });
  it("keeps the no-room filter on for bitcoin whatever was learned", async () => {
    const { relaxableFilters } = await import("./signal-filter-learning.server");
    const m = { no_room: { relaxed: true }, choppy: { relaxed: true } };
    expect([...relaxableFilters("BTCUSD", m)]).toEqual(["choppy"]);
    expect([...relaxableFilters("XAUUSD", m)].sort()).toEqual(["choppy", "no_room"]);
  });
});
