import { describe, expect, it } from "vitest";
import { aimBandLot, crossSessionOpen, doublesUp, spreadTooWide } from "./pair-guards";

// The Boss, 2026-12-02: ten losses in a row on the new crosses.
describe("cross pair guards", () => {
  it("crosses only open in London and New York hours; gold and bitcoin any time", () => {
    const at = (iso: string) => Date.parse(iso);
    expect(crossSessionOpen("EURAUD", at("2026-12-02T04:57:00Z"))).toBe(false); // 04:57 UK
    expect(crossSessionOpen("EURAUD", at("2026-12-02T09:00:00Z"))).toBe(true);
    expect(crossSessionOpen("EURAUD", at("2026-12-02T22:30:00Z"))).toBe(false);
    expect(crossSessionOpen("XAUUSD", at("2026-12-02T03:00:00Z"))).toBe(true);
  });
  it("never the same pair twice, nor the same bet on a currency", () => {
    expect(
      doublesUp({ market: "EURAUD", direction: "SELL" }, [{ market: "EURAUD", direction: "SELL" }]),
    ).toMatch(/already open/);
    // EUR/AUD sell and GBP/AUD sell: both long AUD.
    expect(
      doublesUp({ market: "EURAUD", direction: "SELL" }, [{ market: "GBPAUD", direction: "SELL" }]),
    ).toMatch(/same bet on AUD/);
    // Opposite bets, or only the US dollar in common, are fine.
    expect(
      doublesUp({ market: "EURAUD", direction: "BUY" }, [{ market: "GBPAUD", direction: "SELL" }]),
    ).toBeNull();
    expect(
      doublesUp({ market: "USDCAD", direction: "SELL" }, [{ market: "USDSEK", direction: "SELL" }]),
    ).toBeNull();
    expect(
      doublesUp({ market: "XAUUSD", direction: "BUY" }, [{ market: "XAUUSD", direction: "BUY" }]),
    ).toBeNull();
  });
  it("skips pairs whose spread is over 15% of the stop", () => {
    // USD/SEK this morning: spread 0.0043 on a 0.0171 stop (25%).
    expect(spreadTooWide("USDSEK", 0.0043, 0.0171)).toBe(true);
    expect(spreadTooWide("EURUSD", 0.0001, 0.0016)).toBe(false);
    expect(spreadTooWide("XAUUSD", 0.35, 1)).toBe(false);
  });
  it("Aim low's band lot stays at 0.05 or less unless the large band is picked", () => {
    expect(aimBandLot(0.1, "medium")).toBe(0.05);
    expect(aimBandLot(0.03, "small")).toBe(0.03);
    expect(aimBandLot(0.4, "large")).toBe(0.4);
  });
});

describe("crypto (the Boss, 2026-12-05)", () => {
  it("trades day and night, the weekend too", async () => {
    const { crossSessionOpen, isCrypto } = await import("./pair-guards");
    const night = Date.parse("2026-12-05T02:00:00Z");
    expect(crossSessionOpen("ETHUSD", night)).toBe(true);
    expect(crossSessionOpen("SOLUSD", night)).toBe(true);
    expect(crossSessionOpen("EURAUD", night)).toBe(false);
    expect(isCrypto("TRXUSD")).toBe(true);
    expect(isCrypto("EURUSD")).toBe(false);
  });
  it("knows Vantage's coins per lot", async () => {
    const { usdPerLotMove } = await import("./trade-bias");
    expect(usdPerLotMove("SOLUSD", 150)).toBe(10);
    expect(usdPerLotMove("XRPUSD", 0.6)).toBe(10000);
    expect(usdPerLotMove("TRXUSD", 0.2)).toBe(100000);
    expect(usdPerLotMove("DOGEUSD", 0.1)).toBeNull();
  });
});
