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
  it("puts the pips pairs ahead of crypto at the same prices", () => {
    const ranked = rankByRebate({ EURUSD: 1.1, GBPUSD: 1.3, ETHUSD: 3000 });
    expect(ranked[0].spec.market).toMatch(/USD$/);
    expect(ranked.at(-1)?.spec.market).toBe("ETHUSD");
  });
});
