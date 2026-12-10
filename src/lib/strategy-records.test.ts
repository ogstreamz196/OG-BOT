import { describe, expect, it } from "vitest";
import { scoreboard, strategyBenched, strategyOf } from "./strategy-records";

describe("results per strategy (the Boss, 2026-12-10)", () => {
  it("names the strategy from the plan's feeds, most specific first", () => {
    expect(strategyOf({ flood: true, grid: true })).toBe("grid");
    expect(strategyOf({ flood: true, range: true })).toBe("range");
    expect(strategyOf({ flood: true })).toBe("flood");
    expect(strategyOf({ hedge: true, rangeHedge: true })).toBe("range");
    expect(strategyOf({ trendTight: true })).toBe("trend");
    expect(strategyOf(undefined)).toBe("signal");
  });
  it("benches one strategy on a market and leaves the others trading", () => {
    const at = (i: number) => new Date(Date.UTC(2026, 11, 1, i)).toISOString();
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => ({ market: "XAUUSD", opened_at: at(i), profit: -4, strategy: "grid" })),
      ...Array.from({ length: 10 }, (_, i) => ({ market: "XAUUSD", opened_at: at(i), profit: 3, strategy: "range" })),
    ];
    expect(strategyBenched(rows, "XAUUSD", "grid")).toBe(true);
    expect(strategyBenched(rows, "XAUUSD", "range")).toBe(false);
    expect(scoreboard(rows)[0]).toEqual({ strategy: "range", trades: 10, winPct: 100, pnl: 30 });
  });
});
