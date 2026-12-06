import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

// The Boss, 2026-12-02: "check every 10 mins, close all trades which are in profit by 1usd or above".
describe("banking $1+ every 10 minutes", () => {
  it("picks only the bot's own trades $1 or more in profit", async () => {
    const { positionsToBank } = await import("./mt5-autotrade.server");
    const ours = new Set(["1", "2", "3"]);
    expect(
      positionsToBank(
        [
          { id: "1", profit: 1 },
          { id: "2", profit: 0.99 },
          { id: "3", profit: 14.7 },
          { id: "9", profit: 50 }, // not the bot's
        ],
        ours,
      ),
    ).toEqual(["1", "3"]);
  });
  it("is a switch on the copy card, on by default", async () => {
    const { panelKeyboard, applyPanelAction } = await import("./copy-settings-bot.server");
    const strat = {
      sniper: false,
      hedges: false,
      rangeHedge: false,
      patternsAlongside: false,
      trendTight: true,
    };
    const on = panelKeyboard({}, strat)
      .inline_keyboard.flat()
      .map((b) => b.text);
    expect(on).toContain("💵 Bank $1+ every 10m ✅");
    const off = panelKeyboard({ bank10: false }, strat)
      .inline_keyboard.flat()
      .map((b) => b.text);
    expect(off).toContain("💵 Bank $1+ every 10m ❌");
    expect(applyPanelAction({}, "cs:bank10:off").next).toMatchObject({ bank10: false });
    const { allowedAction } = await import("./trading-switches.functions");
    expect(allowedAction("cs:bank10:on")).toBe(true);
  });
});

describe("the $1 bank scales with the lot (2026-12-03)", () => {
  it("$1 per 0.01 lot: a 0.05-lot trade banks from $5", async () => {
    const { positionsToBank } = await import("./mt5-autotrade.server");
    const ours = new Set(["1", "2"]);
    expect(
      positionsToBank(
        [
          { id: "1", profit: 3, volume: 0.05 },
          { id: "2", profit: 5, volume: 0.05 },
        ],
        ours,
      ),
    ).toEqual(["2"]);
  });
  it("the take profit is never closer than the stop", async () => {
    const { tpAtLeastStop } = await import("./risk-sizing");
    expect(
      tpAtLeastStop({ entry: 3700, direction: "BUY", tp: 3702.46, stopDistance: 6.86 }),
    ).toBeCloseTo(3706.86);
    expect(tpAtLeastStop({ entry: 3700, direction: "BUY", tp: 3710, stopDistance: 2 })).toBe(3710);
    expect(tpAtLeastStop({ entry: 59000, direction: "SELL", tp: 58950, stopDistance: 110 })).toBe(
      58890,
    );
    expect(tpAtLeastStop({ entry: 59000, direction: "SELL", tp: 58800, stopDistance: 110 })).toBe(
      58800,
    );
  });
  it("leaves a trade whose stop already locks profit to its trailing stop (the chase)", async () => {
    const { positionsToBank } = await import("./mt5-autotrade.server");
    const ours = new Set(["a", "b", "c"]);
    expect(
      positionsToBank(
        [
          {
            id: "a",
            profit: 9,
            volume: 0.05,
            type: "POSITION_TYPE_BUY",
            openPrice: 100,
            stopLoss: 101,
          },
          {
            id: "b",
            profit: 9,
            volume: 0.05,
            type: "POSITION_TYPE_SELL",
            openPrice: 100,
            stopLoss: 99,
          },
          {
            id: "c",
            profit: 9,
            volume: 0.05,
            type: "POSITION_TYPE_BUY",
            openPrice: 100,
            stopLoss: 95,
          },
        ],
        ours,
      ),
    ).toEqual(["c"]);
  });
});
