import { describe, expect, it } from "vitest";
import { PAIRS, rankByRebate, rebatePerLotUsd } from "./pair-universe";

const spec = (m: string) => PAIRS.find((p) => p.market === m)!;

describe("rebatePerLotUsd", () => {
  it("pays 1.2 pips per lot on forex at $10 a pip", () => {
    expect(rebatePerLotUsd(spec("EURUSD"), 1.1)).toBeCloseTo(12, 6);
  });
  it("pays $15 per million of notional on crypto", () => {
    // 1 ETH lot at $3,000 is $3,000 of notional: $15 per million is $0.045.
    expect(rebatePerLotUsd(spec("ETHUSD"), 3000)).toBeCloseTo(0.045, 6);
  });
  it("is zero for crypto with no price yet", () => {
    expect(rebatePerLotUsd(spec("ETHUSD"), 0)).toBe(0);
  });
});

describe("rankByRebate", () => {
  it("ranks by rebate per lot: silver's $60 pips first, unknown terms and prices last", () => {
    const ranked = rankByRebate({ EURUSD: 1.1, XAGUSD: 30, ETHUSD: 3000 });
    expect(ranked[0].spec.market).toBe("XAGUSD");
    expect(ranked[0].rebateUsd).toBeCloseTo(60, 6);
    // Instruments with no confirmed pip value or contract size pay no estimate, so they sit at zero.
    expect(ranked.find((r) => r.spec.market === "CL-OIL")?.rebateUsd).toBe(0);
    expect(ranked.find((r) => r.spec.market === "Cocoa-Cr")?.rebateUsd).toBe(0);
  });
  it("lists every instrument from the Vantage screenshots", () => {
    const markets = PAIRS.map((p) => p.market);
    for (const m of [
      "COPPER-Cr",
      "Wheat-Cr",
      "XPDUSD.r",
      "XPTUSD.r",
      "CL-OIL",
      "UKOUSD",
      "UKOUSDft",
      "USOUSD",
      "XAGAUD",
      "XAGUSD",
    ])
      expect(markets).toContain(m);
  });
});
