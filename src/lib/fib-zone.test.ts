import { describe, expect, it } from "vitest";
import { fibZone, fibZoneBenched } from "./fib-zone";

// 120 candles rising from 100 to 200 (low first, high last), then 3 more.
const up = (tail: { h: number; l: number }[]) => [
  ...Array.from({ length: 120 }, (_, i) => ({
    l: 100 + (i * 100) / 119 - 1,
    h: 100 + (i * 100) / 119 + 1,
  })),
  ...tail,
];

describe("fib zones from the previous high and low (the Boss, 2026-12-20)", () => {
  it("measures a buy from the high down and names the fib level", () => {
    // window: low 99, high 201 (span 102); a pull back to 138 is (201-138)/102 = 0.618
    const z = fibZone(
      up([
        { h: 160, l: 150 },
        { h: 150, l: 140 },
        { h: 145, l: 138 },
      ]),
      "BUY",
    );
    expect(z?.zone).toBe("f618");
    expect(z?.depth).toBeCloseTo(0.618, 2);
  });
  it("calls the previous low, past it and a shallow dip", () => {
    expect(
      fibZone(
        up([
          { h: 110, l: 104 },
          { h: 106, l: 100 },
          { h: 103, l: 101 },
        ]),
        "BUY",
      )?.zone,
    ).toBe("prev");
    expect(
      fibZone(
        up([
          { h: 100, l: 92 },
          { h: 95, l: 90 },
          { h: 94, l: 91 },
        ]),
        "BUY",
      )?.zone,
    ).toBe("beyond");
    expect(
      fibZone(
        up([
          { h: 200, l: 195 },
          { h: 199, l: 196 },
          { h: 199, l: 197 },
        ]),
        "BUY",
      )?.zone,
    ).toBe("shallow");
  });
  it("mirrors it for a sell and counts the entry as the tip when further", () => {
    expect(
      fibZone(
        up([
          { h: 200, l: 196 },
          { h: 202, l: 198 },
          { h: 203, l: 199 },
        ]),
        "SELL",
      )?.zone,
    ).toBe("prev");
    expect(
      fibZone(
        up([
          { h: 165, l: 158 },
          { h: 162, l: 156 },
          { h: 165, l: 157 },
        ]),
        "BUY",
        150,
      )?.zone,
    ).toBe("f500");
  });
  it("needs enough candles", () => {
    expect(fibZone([{ h: 2, l: 1 }], "BUY")).toBeNull();
  });
  it("benches a zone that keeps losing on a market, not the others", () => {
    const at = (i: number) => new Date(Date.UTC(2026, 11, 20, 10, i)).toISOString();
    const rows = [
      ...Array.from({ length: 8 }, (_, i) => ({
        market: "XAUUSD",
        opened_at: at(i),
        profit: -4,
        fib_zone: "between",
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        market: "XAUUSD",
        opened_at: at(20 + i),
        profit: 3,
        fib_zone: "f618",
      })),
    ];
    expect(fibZoneBenched(rows, "XAUUSD", "between")).toBe(true);
    expect(fibZoneBenched(rows, "XAUUSD", "f618")).toBe(false);
    expect(fibZoneBenched(rows, "BTCUSD", "between")).toBe(false);
  });
});
