import { describe, expect, it } from "vitest";
import { applyPanelAction, panelKeyboard } from "./copy-settings-bot.server";
import { allowedAction } from "./trading-switches.functions";

// The Boss, 2026-12-02: the daily brake (3% down: no new trades) as a switch on the copy card.
describe("🛑 Daily brake switch", () => {
  const strat = {
    sniper: false,
    hedges: false,
    rangeHedge: false,
    patternsAlongside: false,
    trendTight: true,
  };
  it("is on by default and can be turned off", () => {
    const on = panelKeyboard({}, strat)
      .inline_keyboard.flat()
      .map((b) => b.text);
    expect(on).toContain("🛑 Daily brake ✅");
    const off = panelKeyboard({ dailyBrake: false }, strat)
      .inline_keyboard.flat()
      .map((b) => b.text);
    expect(off).toContain("🛑 Daily brake ❌");
    expect(applyPanelAction({}, "cs:brake:off").next).toMatchObject({ dailyBrake: false });
    expect(allowedAction("cs:brake:on")).toBe(true);
  });
});
