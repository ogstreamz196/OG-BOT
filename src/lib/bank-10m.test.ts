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
