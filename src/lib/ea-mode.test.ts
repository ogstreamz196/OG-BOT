import { describe, expect, it } from "vitest";
import { applyPanelAction, panelKeyboard, panelText } from "./copy-settings-bot.server";
import { copySettings } from "./copy-feed";
import {
  EA_FRAME_MS,
  EA_RULES,
  atrSeries,
  closedBars,
  eaAllows,
  eaGate,
  eaLevels,
  eaManage,
  eaSignal,
  eaSwitch,
  entryWindowOpen,
  riskFromSetupKey,
  rsiSeries,
  spreadSpiking,
  trendOf,
  type Bar,
} from "./ea-mode";
import { allowedAction } from "./trading-switches.functions";
import { strategyOf } from "./strategy-records";

const T0 = Date.UTC(2026, 11, 11, 10, 0, 0);
const bar = (i: number, o: number, h: number, l: number, c: number, frame = EA_FRAME_MS): Bar => ({
  t: T0 + i * frame,
  o,
  h,
  l,
  c,
});

describe("EA MODE switch", () => {
  it("turns every other strategy off and puts them back", () => {
    const before = copySettings(
      JSON.stringify({ hft: true, aimLow: true, aimLowUsd: 7, holdMin: 15, paused: false }),
    );
    const on = eaSwitch(before, true);
    expect(on).toMatchObject({
      eaMode: true,
      hft: false,
      flood: false,
      aimLow: false,
      bank10: false,
      metaTradeSl: false,
      holdMin: 0,
      paused: false,
      aimLowUsd: 7,
    });
    // Survives a save and a read.
    const off = eaSwitch(copySettings(JSON.stringify(on)), false);
    expect(off).toEqual({ ...before, eaMode: false });
    // bank10 and metaTradeSl were unset (on by default) and come back unset.
    expect(off.bank10).toBeUndefined();
    expect(off.metaTradeSl).toBeUndefined();
  });

  it("is a card button and an allowed website action", () => {
    const tap = applyPanelAction({}, "cs:ea:on");
    expect(tap.next?.eaMode).toBe(true);
    expect(tap.toast).toContain("EA MODE ON");
    const rows = panelKeyboard(tap.next!).inline_keyboard.flat();
    expect(rows.some((b) => b.callback_data === "cs:ea:off")).toBe(true);
    expect(panelText(tap.next!)).toContain("🤖 EA MODE: ON");
    expect(allowedAction("cs:ea:on")).toBe(true);
    expect(allowedAction("cs:ea:maybe")).toBe(false);
  });

  it("ends when another strategy is switched on", () => {
    const on = applyPanelAction({}, "cs:ea:on").next!;
    const hft = applyPanelAction(on, "cs:hft:on");
    expect(hft.next?.eaMode).toBe(false);
    expect(hft.next?.hft).toBe(true);
    expect(hft.toast).toContain("EA MODE off");
  });

  it("lets only EA trades on the account while it's on", () => {
    expect(eaAllows(true, { flood: true })).toMatch(/EA MODE is on/);
    expect(eaAllows(true, { ea: true })).toBeNull();
    expect(eaAllows(false, { ea: true })).toMatch(/EA MODE is off/);
    expect(eaAllows(false, {})).toBeNull();
    expect(strategyOf({ ea: true, flood: true })).toBe("ea");
  });
});

describe("EA MODE indicators", () => {
  it("drops the bar still forming", () => {
    const bars = [bar(0, 1, 1, 1, 1), bar(1, 1, 1, 1, 1), bar(2, 1, 1, 1, 1)];
    expect(closedBars(bars, EA_FRAME_MS, T0 + 2 * EA_FRAME_MS + 1000)).toHaveLength(2);
    expect(closedBars(bars, EA_FRAME_MS, T0 + 3 * EA_FRAME_MS)).toHaveLength(3);
  });

  it("matches MT5's ATR (simple average) and RSI (Wilder)", () => {
    const bars = Array.from({ length: 20 }, (_, i) => bar(i, 100, 102, 98, 100));
    expect(atrSeries(bars, 14).at(-1)).toBeCloseTo(4, 6);
    expect(rsiSeries([1, 2, 3, 4, 5, 6, 7, 8], 7).at(-1)).toBe(100);
  });

  it("reads the 15-minute trend", () => {
    const up = Array.from({ length: 80 }, (_, i) =>
      bar(i, 100 + i, 101 + i, 99 + i, 100.5 + i, 900_000),
    );
    const down = up.map((b) => ({ ...b, o: -b.o, h: -b.l, l: -b.h, c: -b.c }));
    expect(trendOf(up)).toBe(1);
    expect(trendOf(down)).toBe(-1);
  });
});

describe("EA MODE signal", () => {
  const trendUp = Array.from({ length: 80 }, (_, i) =>
    bar(i, 90_000 + 20 * i, 90_010 + 20 * i, 89_990 + 20 * i, 90_015 + 20 * i, 900_000),
  );

  it("needs enough bars, a trend and room for the spread", () => {
    expect(eaSignal([], trendUp, 17)).toEqual({ skip: "not enough 5-minute bars" });
    const flat = Array.from({ length: 80 }, (_, i) => bar(i, 90_000, 90_100, 89_900, 90_000));
    expect(eaSignal(flat, flat, 17)).toEqual({ skip: "no clear 15-minute trend" });
    // ATR 200 against a $50 spread: under 5 spreads.
    expect(eaSignal(flat, trendUp, 50)).toEqual({ skip: "the move is too small for the spread" });
  });

  it("finds a buy in an uptrend after a dip to the EMA, and nothing against the trend", () => {
    // A steady climb, a dip to the EMA, then a strong close back over the dip bar's high.
    const m5: Bar[] = [];
    let p = 90_000;
    for (let i = 0; i < 70; i++) {
      const up = i % 3 !== 2;
      const o = p;
      const c = up ? p + 60 : p - 30;
      m5.push(bar(i, o, Math.max(o, c) + 40, Math.min(o, c) - 40, c));
      p = c;
    }
    const closes = m5.map((b) => b.c);
    const emaNow = closes.slice(-21).reduce((a, b) => a + b, 0) / 21; // near the EMA
    const dip = bar(70, p, p + 10, emaNow - 10, emaNow + 20);
    const go = bar(71, dip.c, dip.h + 160, dip.c - 10, dip.h + 150);
    const s = eaSignal([...m5, dip, go], trendUp, 17);
    expect(s).toMatchObject({ direction: "BUY" });
    expect(["pullback", "breakout"]).toContain((s as { setup: string }).setup);
    // The same chart in a downtrend: no buy.
    const trendDown = trendUp.map((b) => ({
      ...b,
      o: 200_000 - b.o,
      h: 200_000 - b.l,
      l: 200_000 - b.h,
      c: 200_000 - b.c,
    }));
    expect(eaSignal([...m5, dip, go], trendDown, 17)).toHaveProperty("skip");
  });
});

describe("EA MODE levels and exits", () => {
  it("enters on the right side of the spread with the stop 1.2 ATR away", () => {
    const buy = eaLevels({ direction: "BUY", atr: 100 }, { bid: 90_000, ask: 90_017 });
    expect(buy).toEqual({ entry: 90_017, stop: 89_897, tp: 90_197, risk: 120 });
    const sell = eaLevels({ direction: "SELL", atr: 100 }, { bid: 90_000, ask: 90_017 });
    expect(sell).toEqual({ entry: 90_000, stop: 90_120, tp: 89_820, risk: 120 });
    // A target under 3 spreads isn't worth it.
    expect(eaLevels({ direction: "BUY", atr: 20 }, { bid: 90_000, ask: 90_017 })).toBeNull();
  });

  const t = { direction: "BUY" as const, entry: 90_000, stop: 89_880, risk: 120, openedAt: T0 };
  const calm = { close: 90_050, ema: 90_000, atr: 100 };

  it("moves the stop to breakeven, then trails, only forward", () => {
    expect(eaManage(t, { bid: 90_050, ask: 90_067 }, calm, T0 + 60_000)).toBeNull();
    // 0.7R up: the stop locks 0.1R.
    expect(eaManage(t, { bid: 90_090, ask: 90_107 }, calm, T0 + 60_000)).toEqual({ stop: 90_012 });
    // 1.5R up: the ATR trail is further forward.
    expect(eaManage(t, { bid: 90_180, ask: 90_197 }, calm, T0 + 60_000)).toEqual({ stop: 90_080 });
    // Never during a spread spike.
    expect(eaManage(t, { bid: 90_180, ask: 90_197 }, calm, T0 + 60_000, true)).toBeNull();
    // Never backwards.
    expect(
      eaManage({ ...t, stop: 90_100 }, { bid: 90_180, ask: 90_197 }, calm, T0 + 60_000),
    ).toBeNull();
  });

  it("cuts a loser early when the trend goes, and times out a trade going nowhere", () => {
    const lost = { close: 89_900, ema: 90_000, atr: 100 };
    expect(eaManage(t, { bid: 89_930, ask: 89_947 }, lost, T0 + 3 * EA_FRAME_MS)).toEqual({
      close: "early cut",
    });
    // Too soon for the early cut.
    expect(eaManage(t, { bid: 89_930, ask: 89_947 }, lost, T0 + 2 * EA_FRAME_MS)).toBeNull();
    expect(
      eaManage(t, { bid: 90_010, ask: 90_027 }, calm, T0 + EA_RULES.maxBars * EA_FRAME_MS),
    ).toEqual({ close: "time stop" });
  });

  it("reads 1R from the setup key", () => {
    expect(riskFromSetupKey("BTCUSD|BUY|90017.00|89897.00")).toBeCloseTo(120, 6);
    expect(riskFromSetupKey("bad")).toBeNull();
  });

  it("opens only in the first quarter of the next bar and skips spread spikes", () => {
    expect(entryWindowOpen(T0, T0 + EA_FRAME_MS + 30_000)).toBe(true);
    expect(entryWindowOpen(T0, T0 + EA_FRAME_MS + 90_000)).toBe(false);
    expect(spreadSpiking(40, 17)).toBe(true);
    expect(spreadSpiking(20, 17)).toBe(false);
  });
});

describe("EA MODE limits", () => {
  const now = T0 + 12 * 3_600_000;
  const row = (status: string, profit: number | null, minsAgo: number) => ({
    status,
    profit,
    created_at: new Date(now - (minsAgo + 10) * 60_000).toISOString(),
    opened_at: new Date(now - (minsAgo + 10) * 60_000).toISOString(),
    closed_at: status === "closed" ? new Date(now - minsAgo * 60_000).toISOString() : null,
  });

  it("goes when nothing stops it", () => {
    expect(eaGate([row("closed", 5, 30)], 1000, now)).toBeNull();
  });
  it("caps trades open at once", () => {
    expect(eaGate([row("open", null, 1), row("open", null, 2)], 1000, now)).toMatch(/already open/);
  });
  it("waits a bar after a loss and pauses after a losing streak", () => {
    expect(eaGate([row("closed", -5, 2)], 1000, now)).toMatch(/cooling down/);
    const streak = [1, 2, 3, 4, 5].map((i) => row("closed", -5, 10 * i));
    expect(eaGate(streak, 1000, now)).toMatch(/5 losses in a row/);
  });
  it("stops for the day at 3% of the balance", () => {
    expect(eaGate([row("closed", -31, 30), row("closed", 1, 40)], 1000, now)).toMatch(
      /day's EA loss/,
    );
  });
});
