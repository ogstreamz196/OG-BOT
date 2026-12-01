import { describe, expect, it } from "vitest";
import { parseCandles } from "./broker-candles";

const bar = (time: string, o: number, h: number, l: number, c: number, tickVolume = 10) => ({
  time,
  open: o,
  high: h,
  low: l,
  close: c,
  tickVolume,
});

describe("parseCandles", () => {
  it("sorts by time and keeps one bar per time", () => {
    const out = parseCandles([
      bar("2026-11-30T10:01:00Z", 1.1, 1.2, 1.0, 1.15),
      bar("2026-11-30T10:00:00Z", 1.0, 1.1, 0.9, 1.05),
      bar("2026-11-30T10:00:00Z", 1.0, 1.1, 0.9, 1.05),
    ]);
    expect(out.map((c) => c.time)).toEqual([
      Date.parse("2026-11-30T10:00:00Z"),
      Date.parse("2026-11-30T10:01:00Z"),
    ]);
  });
  it("drops bars with missing, zero or impossible numbers", () => {
    const out = parseCandles([
      bar("2026-11-30T10:00:00Z", 1, 0.5, 0.9, 1), // high below low
      bar("2026-11-30T10:01:00Z", 0, 1, 0, 1), // zero open
      { time: "nope", open: 1, high: 1, low: 1, close: 1 },
      bar("2026-11-30T10:02:00Z", 1, 1.2, 0.9, 1.1),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].close).toBe(1.1);
  });
  it("returns nothing for a non-list", () => {
    expect(parseCandles(null)).toEqual([]);
    expect(parseCandles({ candles: [] })).toEqual([]);
  });
});
