import { describe, expect, it } from "vitest";
import { GENERATE_SIGNAL_TEXT, isGenerateSignal } from "./telegram-signals";
import { extraScanAsks } from "./signal-broadcast.server";
import { detectTradeIntent } from "./trade-signal";
import { EXTRA_PER_PASS, SIGNAL_MARKETS } from "./signal-markets";

describe("the ⚡ button scouts every market (the Boss, 2026-12-01)", () => {
  it("is called Generate Signal Now, and the old BTC button still works", () => {
    expect(GENERATE_SIGNAL_TEXT).toBe("⚡ Generate Signal Now");
    expect(isGenerateSignal("⚡ Generate Signal Now")).toBe(true);
    expect(isGenerateSignal("⚡ Generate BTC Signal Now")).toBe(true);
    expect(isGenerateSignal("generate a cuss")).toBe(false);
  });
});

describe("the other pairs join the automatic scan", () => {
  it("only while the All other pairs switch is on, never gold or bitcoin twice", () => {
    expect(extraScanAsks(SIGNAL_MARKETS, "5m", false)).toEqual([]);
    const all = extraScanAsks(SIGNAL_MARKETS, "5m", true);
    expect(all.slice(0, 4)).toEqual([
      "XAGUSD signal 5m",
      "EURUSD signal 5m",
      "GBPUSD signal 5m",
      "USOUSD signal 5m",
    ]);
    expect(all.some((a) => a.startsWith("XAUUSD") || a.startsWith("BTCUSD"))).toBe(false);
  });
  it("every ask reads the right market", () => {
    for (const ask of extraScanAsks(SIGNAL_MARKETS, "5m", true))
      expect(detectTradeIntent(ask)?.code).toBe(ask.split(" ")[0]);
  });
});

describe("the Boss's pair list (2026-12-01)", () => {
  it("reads a few pairs each pass and every pair within a few passes", () => {
    const seen = new Set<string>();
    for (let slot = 0; slot < 12; slot++) {
      const asks = extraScanAsks(SIGNAL_MARKETS, "5m", true, slot);
      expect(asks.length).toBe(EXTRA_PER_PASS);
      for (const a of asks) seen.add(a.split(" ")[0]);
    }
    expect(seen.size).toBe(SIGNAL_MARKETS.length - 2);
  });
  it("every new market is read from Vantage's own candles, under Vantage's name", () => {
    const want: Record<string, string> = {
      US30: "DJ30.r",
      NAS100: "NAS100.r",
      GER40: "GER40.r",
      NATGAS: "NG-Cr",
      XAUJPY: "XAUJPY",
      USDTRY: "USDTRY",
      GBPNZD: "GBPNZD",
      UKOUSD: "UKOUSD",
    };
    for (const [code, broker] of Object.entries(want)) {
      const inst = detectTradeIntent(`${code} signal 5m`);
      expect(inst?.code).toBe(code);
      expect(inst?.broker).toBe(broker);
    }
    expect(SIGNAL_MARKETS).not.toContain("USDHKD");
  });
});

describe("commodities first (the best rebate, 2026-12-03)", () => {
  it("half of each pass is commodities, the rest still come round", async () => {
    const { COMMODITY_MARKETS, priorityRotating } = await import("./signal-markets");
    const extras = SIGNAL_MARKETS.filter((m) => m !== "XAUUSD" && m !== "BTCUSD");
    for (let slot = 0; slot < 5; slot++) {
      const pass = priorityRotating(extras, slot);
      expect(pass).toHaveLength(EXTRA_PER_PASS);
      expect(pass.filter((m) => COMMODITY_MARKETS.has(m))).toHaveLength(3);
    }
    expect(priorityRotating(["EURUSD", "GBPUSD"], 0)).toEqual(["EURUSD", "GBPUSD"]);
  });
});
