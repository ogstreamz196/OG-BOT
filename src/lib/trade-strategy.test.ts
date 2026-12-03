import { describe, expect, it } from "vitest";
import { BASE_LOT, growthLot, MAX_GROWTH_LOT, strategyBlocks } from "./trade-strategy";

describe("the trading strategy (the Boss, 2026-11-29)", () => {
  it("bitcoin and gold trade on every chart again (the Boss, 2026-11-29)", () => {
    for (const f of ["1m", "5m", "15m", "1h"]) {
      expect(strategyBlocks("BTCUSD", f)).toBeNull();
      expect(strategyBlocks("XAUUSD", f)).toBeNull();
    }
  });

  it("never bitcoin's losing setup; the same setup on gold is fine", () => {
    expect(strategyBlocks("BTCUSD", "1h", "Liquidity sweep & reclaim")).toMatch(/loses on bitcoin/);
    expect(strategyBlocks("BTCUSD", "1h", "Wick rejection")).toBeNull();
    expect(strategyBlocks("XAUUSD", "1m", "Liquidity sweep & reclaim")).toBeNull();
  });

  it("grows slowly: 0.01 more for every $250 gained, back down when it falls, capped", () => {
    expect(growthLot(200, 200)).toBe(BASE_LOT);
    expect(growthLot(449, 200)).toBe(0.01);
    expect(growthLot(450, 200)).toBe(0.02);
    expect(growthLot(1000, 200)).toBe(0.04);
    expect(growthLot(150, 200)).toBe(0.01);
    expect(growthLot(1_000_000, 200)).toBe(MAX_GROWTH_LOT);
    expect(growthLot(null, 200)).toBe(0.01);
  });
});

describe("the rebate, for the Boss's card only", () => {
  it("commodities ~£12.69 a lot, forex ~£4.49, crypto ~£0.65 (2026-12-03 report)", async () => {
    const { rebateEarned } = await import("./trade-strategy");
    expect(
      rebateEarned([
        { market: "XAUUSD", volume: 0.01 },
        { market: "XAGUSD", volume: "0.02" },
        { market: "BTCUSD", volume: 0.01 },
        { market: "EURUSD", volume: 0.05 },
      ]),
    ).toEqual({ gbp: 0.61, lots: 0.09 });
  });
  it("the card line shows it; nothing before any lots", async () => {
    const { accountLines } = await import("./copy-settings-bot.server");
    const base = { balance: 500, open: 0, wins: 1, losses: 0, form: [] };
    expect(accountLines({ ...base, rebate: { gbp: 0.27, lots: 0.09 } }).join("\n")).toMatch(
      /💸 Rebate this month: about £0\.27 on 0\.09 lots/,
    );
    expect(accountLines({ ...base, rebate: { gbp: 0, lots: 0 } }).join("\n")).not.toMatch(/Rebate/);
  });
});
