import { describe, expect, it } from "vitest";
import { formingWickReversal, LOOKBACK, WICK_BASE, WICK_MAX } from "./wick-sniper";
import { nearEntry } from "./signal-entry";

const flat = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ t: i * 60_000, o: 100, h: 101, l: 99, c: 100 }));

describe("the 1-minute wick sniper (same candle)", () => {
  it("sells the top of a wick that spiked past the recent high and snapped back", () => {
    const forming = { t: LOOKBACK * 60_000, o: 100.2, h: 103, l: 100, c: 100.3 };
    const hit = formingWickReversal(flat(LOOKBACK), forming, 100.3);
    expect(hit?.direction).toBe("SELL");
    expect(hit!.stop).toBeGreaterThan(103);
    expect(hit!.confidencePct).toBeGreaterThanOrEqual(WICK_BASE);
    expect(hit!.confidencePct).toBeLessThanOrEqual(WICK_MAX);
  });
  it("buys the bottom of a wick below the recent low", () => {
    const forming = { t: LOOKBACK * 60_000, o: 99.8, h: 100, l: 97, c: 99.7 };
    const hit = formingWickReversal(flat(LOOKBACK), forming, 99.7);
    expect(hit?.direction).toBe("BUY");
    expect(hit!.stop).toBeLessThan(97);
  });
  it("leaves it when price is still out past the level, there's no wick, or too few candles", () => {
    const still = { t: 0, o: 100, h: 103, l: 100, c: 102.8 };
    expect(formingWickReversal(flat(LOOKBACK), still, 102.8)).toBeNull();
    const small = { t: 0, o: 100, h: 101.2, l: 99.9, c: 100 };
    expect(formingWickReversal(flat(LOOKBACK), small, 100)).toBeNull();
    const forming = { t: 0, o: 100.2, h: 103, l: 100, c: 100.3 };
    expect(formingWickReversal(flat(5), forming, 100.3)).toBeNull();
  });
});

describe("every setup enters near its planned price", () => {
  const plan = { direction: "BUY" as const, entry: 100, entryType: "limit" as const, stop: 90 };
  it("0.25 of the stop, strong or not (the Boss, 2026-12-03: enter at the planned price)", () => {
    expect(nearEntry({ ...plan, confidencePct: 80 }, 104)).toBe(false);
    expect(nearEntry({ ...plan, confidencePct: 90 }, 104)).toBe(false);
    expect(nearEntry({ ...plan, confidencePct: 90 }, 102)).toBe(true);
    expect(nearEntry({ ...plan, confidencePct: 90 }, 109)).toBe(false);
    expect(nearEntry({ ...plan, confidencePct: 90 }, 90)).toBe(false);
  });
});
