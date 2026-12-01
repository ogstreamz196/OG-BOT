import { describe, expect, it } from "vitest";
import { GENERATE_SIGNAL_TEXT, isGenerateSignal } from "./telegram-signals";
import { extraScanAsks } from "./signal-broadcast.server";
import { detectTradeIntent } from "./trade-signal";
import { SIGNAL_MARKETS } from "./signal-markets";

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
    expect(extraScanAsks(SIGNAL_MARKETS, "5m", true)).toEqual([
      "XAGUSD signal 5m",
      "EURUSD signal 5m",
      "GBPUSD signal 5m",
      "USOUSD signal 5m",
    ]);
  });
  it("every ask reads the right market", () => {
    for (const ask of extraScanAsks(SIGNAL_MARKETS, "5m", true))
      expect(detectTradeIntent(ask)?.code).toBe(ask.split(" ")[0]);
  });
});
