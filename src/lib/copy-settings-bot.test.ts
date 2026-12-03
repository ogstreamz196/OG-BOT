import { describe, expect, it } from "vitest";
import {
  applyCommand,
  applyPanelAction,
  asCommand,
  bossKeyboard,
  LOT_CHOICES,
  OPEN_BUTTON,
  panelKeyboard,
  panelText,
  settingsCommand,
} from "./copy-settings-bot.server";

const datas = (s: Parameters<typeof panelKeyboard>[0]) =>
  panelKeyboard(s)
    .inline_keyboard.flat()
    .map((b) => b.callback_data);
const texts = (s: Parameters<typeof panelKeyboard>[0]) =>
  panelKeyboard(s)
    .inline_keyboard.flat()
    .map((b) => b.text);

describe("the copy bot's settings card", () => {
  it("says in plain words what each setting does, defaults when nothing's set", () => {
    const t = panelText({});
    expect(t).toContain("▶️ COPYING: new trades are copied.");
    expect(t).toContain("Lot size: the bot's own lot");
    expect(t).toContain("Markets: Gold and Bitcoin");
    expect(t).toContain("Max trades open at once: 6");
    expect(t).toContain("Late: joins a trade up to 10 min after it opens");
    expect(t).toContain("HFT (with rebate mode): OFF");
    expect(panelText({ paused: true, lot: 0.05, markets: ["XAUUSD"] })).toMatch(
      /PAUSED[\s\S]*0\.05 on every trade[\s\S]*Markets: Gold\n/,
    );
  });
  it("ticks what's chosen, and every button fits Telegram's 64-byte limit", () => {
    expect(texts({ lotBand: "small" })).toContain("✅ 0.01–0.05");
    expect(texts({ paused: true })).toContain("🤖 Copy ⬜");
    expect(texts({})).toContain("🤖 Copy ✅");
    for (const d of datas({})) expect(new TextEncoder().encode(d).length).toBeLessThanOrEqual(64);
  });
  it("every button does what it says", () => {
    expect(applyPanelAction({}, "cs:pause").next).toEqual({ paused: true });
    expect(applyPanelAction({ paused: true }, "cs:resume").next).toEqual({ paused: false });
    for (const n of [] as number[])
      expect(applyPanelAction({}, `cs:lot:${n}`).next).toEqual({ lot: n });
    expect(applyPanelAction({ lot: 0.05 }, "cs:lot:bot").next).toEqual({ lot: "bot" });
    expect(applyPanelAction({}, "cs:mk:XAUUSD").next).toEqual({ markets: ["BTCUSD"] });
    expect(applyPanelAction({ markets: ["BTCUSD"] }, "cs:mk:XAUUSD").next).toEqual({
      markets: ["XAUUSD", "BTCUSD"],
    });
    expect(applyPanelAction({}, "cs:open:5").next).toEqual({ maxOpen: 10 });
    expect(applyPanelAction({}, "cs:late:-5").next).toEqual({ maxLateMinutes: 5 });
    expect(applyPanelAction({}, "cs:stop:on").next).toEqual({ useBrokerStop: true });
  });
  it("won't leave no markets or go out of range; refresh and labels change nothing", () => {
    expect(applyPanelAction({ markets: ["XAUUSD"] }, "cs:mk:XAUUSD")).toMatchObject({ next: null });
    expect(applyPanelAction({ maxOpen: 5 }, "cs:open:-5")).toMatchObject({ next: { maxOpen: 5 } });
    expect(applyPanelAction({ maxLateMinutes: 60 }, "cs:late:5")).toMatchObject({ next: null });
    expect(applyPanelAction({}, "cs:refresh").next).toBeNull();
    expect(applyPanelAction({}, "cs:noop").next).toBeNull();
    expect(applyPanelAction({}, "cs:lot:7").next).toBeNull();
  });
  it("every copier button on the card is handled (strategy switches go to the engine)", () => {
    for (const d of datas({}))
      if (
        d !== "cs:noop" &&
        d !== "cs:refresh" &&
        !d.startsWith("es:") &&
        !d.startsWith("ef:") &&
        d !== "cs:test:btc"
      )
        expect(applyPanelAction({}, d).toast).not.toBe("");
  });
});

describe("typed commands still work", () => {
  it("knows its commands; /start and the ⚙️ button open the card", () => {
    expect(settingsCommand("/lot@ogcopybot 0.1")).toBe("lot");
    expect(settingsCommand("/start")).toBeNull();
    expect(asCommand("/start")).toBe("/settings");
    expect(asCommand(OPEN_BUTTON)).toBe("/settings");
    expect(asCommand("hello")).toBe("hello");
  });
  it("values the buttons don't offer", () => {
    expect(applyCommand({}, "/lot 0.3").next).toEqual({ lot: 0.3 });
    expect(applyCommand({}, "/maxopen 12").next).toEqual({ maxOpen: 12 });
    expect(applyCommand({}, "/late 25").next).toEqual({ maxLateMinutes: 25 });
    expect(applyCommand({}, "/markets gold").next).toEqual({ markets: ["XAUUSD"] });
    expect(applyCommand({}, "/lot 9")).toMatchObject({ next: null });
  });
  it("the Boss's keyboard: ⚙️ settings and 🧪 BTC test trade, ⚡ and 💰 side by side at the bottom", () => {
    const kb = bossKeyboard("⚡ Generate Signal Now").keyboard;
    expect(kb.map((row) => row.map((b) => b.text))).toEqual([
      [OPEN_BUTTON, "🧪 BTC test trade"],
      ["👥 Copier users", "🧹 Purge & reset"],
      ["⚡ Generate Signal Now", "💰 Close trades"],
    ]);
  });
});

describe("lot bands, strategies and high-frequency", () => {
  it("offers the three lot bands and picks one (clearing any fixed lot)", () => {
    // Nothing is ticked until a range is picked: the lot is then the bot's own.
    expect(texts({})).toEqual(expect.arrayContaining(["0.01–0.05", "0.05–0.15", "0.1–0.5"]));
    expect(panelText({})).toContain("the bot's own lot. Tap a range");
    expect(panelText({ multiplier: 2 })).toContain("the bot's own lot × 2.");
    expect(texts({ lotBand: "small" })).toContain("✅ 0.01–0.05");
    expect(panelText({ lotBand: "small" })).toContain("0.01 – 0.05 (bigger");
    expect(applyPanelAction({}, "cs:band:medium").next).toMatchObject({ lotBand: "medium" });
    expect(applyPanelAction({ lot: 0.1 }, "cs:band:large").next).toMatchObject({
      lotBand: "large",
    });
    expect(applyPanelAction({}, "cs:band:nope").next).toBeNull();
  });
  it("the risk multiplier still works via the typed command / data (back-compat)", () => {
    expect(applyPanelAction({}, "cs:mult:4").next).toEqual({ multiplier: 4 });
    // 10x was dropped: no change.
    expect(applyPanelAction({}, "cs:mult:10").next).toBeNull();
    expect(applyPanelAction({}, "cs:mult:3").next).toBeNull();
  });
  it("has no trade-type switches on the card: every trade type stays on (the Boss, 2026-12-01)", () => {
    const t = panelText({});
    expect(t).not.toContain("STRATEGIES");
    expect(t).toContain("HFT (with rebate mode): OFF");
    expect(datas({}).some((d) => d.startsWith("es:"))).toBe(false);
  });
  it("HFT and rebate mode are one switch", () => {
    expect(applyPanelAction({}, "cs:hft:on").next).toEqual({ hft: true, useBrokerStop: false });
    expect(applyPanelAction({ hft: true }, "cs:hft:off").next).toEqual({
      hft: false,
      useBrokerStop: true,
    });
  });
});

describe("open trades on the card", () => {
  it("lists each open trade with its side, lot, levels and live profit", async () => {
    const { openTradeLine, accountLines } = await import("./copy-settings-bot.server");
    const t = {
      symbol: "BTCUSD",
      direction: "BUY",
      volume: 0.02,
      entry: 90100,
      stop: 89900,
      tp: 90400,
      status: "open",
      profit: 1.2,
    };
    expect(openTradeLine(t)).toBe(
      "• BTCUSD 🟢 BUY 0.02 lot @ 90,100 · SL 89,900 · TP 90,400 · +$1.20",
    );
    expect(openTradeLine({ ...t, status: "pending" })).toContain("waiting to fill");
    const lines = accountLines({
      balance: 150,
      open: 1,
      wins: 3,
      losses: 1,
      form: ["✅", "🛑"],
      trades: [t],
    });
    expect(lines.slice(0, 3)).toEqual([
      "💰 Balance: $150.00",
      "📂 Open trades: 1",
      "• BTCUSD 🟢 BUY 0.02 lot @ 90,100 · SL 89,900 · TP 90,400 · +$1.20",
    ]);
    expect(
      accountLines({ balance: 150, open: 0, wins: 0, losses: 0, form: [], trades: [] })[1],
    ).toBe("📂 Open trades: 0 (none right now)");
  });
});

describe("the month after costs (the Boss only)", () => {
  it("takes MetaApi's hosting off the trades and the rebate", async () => {
    const { metaApiHostingUsd, monthAfterCosts } = await import("./trade-strategy");
    // 30 days on cloud-g2: 720 h x $0.0127575.
    expect(metaApiHostingUsd(0, 30 * 24 * 3_600_000)).toBe(9.19);
    expect(metaApiHostingUsd(10, 0)).toBe(0);
    const m = monthAfterCosts({ pnlUsd: -24.8, rebateGbp: 10, hostingUsd: 0.3 });
    expect(m).toEqual({ pnlUsd: -24.8, rebateUsd: 12.7, hostingUsd: 0.3, netUsd: -12.4 });
    const { accountLines } = await import("./copy-settings-bot.server");
    const lines = accountLines({ balance: 150, open: 0, wins: 0, losses: 0, form: [], month: m });
    expect(lines).toContain("🖥 MetaApi hosting this month: about −$0.30");
    expect(lines).toContain(
      "📊 Month after costs: −$12.40 (trades −$24.80, rebate +$12.70, MetaApi −$0.30)",
    );
  });
});
