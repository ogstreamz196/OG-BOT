import { describe, expect, it } from "vitest";
import { allowedAction } from "./trading-switches.functions";
import { applyPanelAction, panelKeyboard } from "./copy-settings-bot.server";
import { applyStrategyTap } from "./engine-strategies-bot.server";
import { DEFAULT_ENGINE_CONFIG } from "./engine-config";

describe("website trading switches", () => {
  it("accepts every switch action the copier card offers", () => {
    const strat = {
      sniper: true,
      hedges: false,
      rangeHedge: true,
      patternsAlongside: false,
      trendTight: true,
    };
    const card = panelKeyboard({ hft: true, useBrokerStop: false }, strat);
    const actions = card.inline_keyboard
      .flat()
      .map((b) => b.callback_data)
      .filter((d): d is string => !!d && !/noop|late|refresh/.test(d));
    for (const a of actions) expect(allowedAction(a), a).toBe(true);
  });

  it("refuses anything else", () => {
    for (const a of [
      "cs:mult:4",
      "cs:lot:0.1",
      "cs:band:huge",
      "es:other:on",
      "cs:open:2",
      3,
      null,
      "",
    ])
      expect(allowedAction(a), String(a)).toBe(false);
  });

  it("each switch does its own job", () => {
    expect(applyPanelAction({}, "cs:pause").next).toMatchObject({ paused: true });
    expect(applyPanelAction({ paused: true }, "cs:resume").next).toMatchObject({ paused: false });
    expect(applyPanelAction({}, "cs:hft:on").next).toMatchObject({ hft: true });
    expect(applyPanelAction({}, "cs:stop:on").next).toMatchObject({ useBrokerStop: true });
    expect(applyPanelAction({}, "cs:mk:XAUUSD").next).toMatchObject({ markets: ["BTCUSD"] });
    expect(applyPanelAction({}, "cs:band:large").next).toMatchObject({ lotBand: "large" });
    expect(applyPanelAction({}, "cs:open:5").next).toMatchObject({ maxOpen: 10 });
    for (const k of ["sniper", "hedges", "rangeHedge", "patternsAlongside"] as const)
      expect(applyStrategyTap(DEFAULT_ENGINE_CONFIG, `es:${k}:on`).next?.strategies[k]).toBe(true);
  });
});

describe("the signals group switchboard on the card", () => {
  const board = {
    group: { posting: true, gold: false, bitcoin: true, pairs: true, deskCheck: true },
    status: ["Last signal: 5 min ago"],
  };
  const strat = {
    sniper: false,
    hedges: false,
    rangeHedge: false,
    patternsAlongside: false,
    trendTight: true,
  };
  it("shows the section and the status, and every switch button is accepted", async () => {
    const { panelText } = await import("./copy-settings-bot.server");
    const text = panelText({}, strat, undefined, board);
    expect(text).toMatch(/📈 Posting: 🥇 Gold/);
    // Signals (posting) and the Boss's copy, then the per-market switches.
    expect(text).toMatch(/✅ SIGNALS: ON/);
    expect(text).toMatch(/✅ COPY: ON/);
    const board2 = panelKeyboard({}, strat, board)
      .inline_keyboard.flat()
      .map((b) => b.callback_data);
    expect(board2).toEqual(
      expect.arrayContaining(["eg:gold:on", "eg:bitcoin:off", "eg:pairs:off"]),
    );
    expect(text).toMatch(/• Last signal: 5 min ago/);
    const kb = panelKeyboard({}, strat, board)
      .inline_keyboard.flat()
      .map((b) => b.callback_data);
    expect(kb).toEqual(expect.arrayContaining(["eg:posting:off", "eg:deskCheck:off", "cs:pause"]));
    expect(kb).toContain("eg:gold:on");
    for (const a of kb.filter((d) => d.startsWith("eg:"))) expect(allowedAction(a), a).toBe(true);
    expect(allowedAction("eg:evil:on")).toBe(false);
  });
  it("draws as before without the switchboard", () => {
    expect(
      panelKeyboard({}, strat)
        .inline_keyboard.flat()
        .some((b) => b.callback_data.startsWith("eg:")),
    ).toBe(false);
  });
});

describe("🎯 Aim low (the Boss, 2026-12-02)", () => {
  it("is a switch on the copy card, with a tick or a cross", () => {
    const strat = {
      sniper: true,
      hedges: false,
      rangeHedge: true,
      patternsAlongside: false,
      trendTight: true,
    };
    const off = panelKeyboard({}, strat)
      .inline_keyboard.flat()
      .map((b) => b.text);
    const on = panelKeyboard({ aimLow: true }, strat)
      .inline_keyboard.flat()
      .map((b) => b.text);
    expect(off).toContain("🎯 Aim low ❌");
    expect(on).toContain("🎯 Aim low ✅");
    expect(applyPanelAction({}, "cs:aimlow:on").next).toMatchObject({ aimLow: true });
    expect(allowedAction("cs:aimlow:off")).toBe(true);
  });
});

describe("Aim low target buttons", () => {
  it("➖/➕ change the target and the website accepts them", async () => {
    const strat = {
      sniper: true,
      hedges: false,
      rangeHedge: true,
      patternsAlongside: false,
      trendTight: true,
    };
    const kb = panelKeyboard({ aimLow: true }, strat).inline_keyboard.flat();
    expect(kb.map((b) => b.text)).toContain("🎯 Target $5");
    expect(applyPanelAction({}, "cs:aimusd:1").next).toMatchObject({ aimLowUsd: 10 });
    expect(applyPanelAction({ aimLowUsd: 10 }, "cs:aimusd:-1").next).toMatchObject({
      aimLowUsd: 5,
    });
    expect(allowedAction("cs:aimusd:1")).toBe(true);
  });
});

describe("lot bands under the Aim low target (the Boss, 2026-12-02)", () => {
  it("sit right below the target row, and a band change moves the target by half", () => {
    const strat = {
      sniper: true,
      hedges: false,
      rangeHedge: true,
      patternsAlongside: false,
      trendTight: true,
    };
    const rows = panelKeyboard({ aimLow: true }, strat).inline_keyboard;
    const target = rows.findIndex((r) => r.some((b) => b.text.startsWith("🎯 Target")));
    expect(rows[target + 1].some((b) => b.callback_data === "cs:band:small")).toBe(true);
    expect(
      applyPanelAction({ lotBand: "small", aimLowUsd: 5 }, "cs:band:medium").next,
    ).toMatchObject({ lotBand: "medium", aimLowUsd: 7.5 });
  });
});
