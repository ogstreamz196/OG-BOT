import { describe, expect, it } from "vitest";
import {
  addReading,
  latestSpread,
  mergeNow,
  nowNeedsSync,
  nowSlice,
  parseSpreads,
  typicalSpread,
  weekHour,
} from "./broker-quotes.server";

// The small "now" copy of the spread model (2026-12-06): the every-minute jobs read 3 KB, not 220 KB.
const T = Date.UTC(2026, 11, 7, 10, 20); // a Monday morning
function fullModel() {
  const m = parseSpreads(null);
  // A week of readings for 20 markets: every hour of the week has a bucket.
  for (let i = 0; i < 20; i++)
    for (let h = 0; h < 168; h++)
      for (let r = 0; r < 5; r++)
        addReading(m, `M${i}`, 0.1 + i / 100 + h / 10_000, T - h * 3_600_000);
  return m;
}

describe("the spread model's now copy", () => {
  it("gives the same answers for right now and is a small fraction of the size", () => {
    const full = fullModel();
    addReading(full, "M3", 0.5, T);
    const slice = nowSlice(full, T);
    for (const m of ["M0", "M3", "M19"]) {
      expect(typicalSpread(slice, m, T)).toBe(typicalSpread(full, m, T));
      expect(latestSpread(slice, m, T)).toBe(latestSpread(full, m, T));
    }
    expect(JSON.stringify(slice).length).toBeLessThan(JSON.stringify(full).length / 20);
  });

  it("readings folded into the copy go back into the full model", () => {
    const full = fullModel();
    const slice = nowSlice(full, T);
    addReading(slice, "M1", 9, T + 60_000);
    addReading(slice, "NEW", 2, T + 60_000);
    const merged = mergeNow(parseSpreads(JSON.stringify(full)), slice);
    expect(merged.markets.M1.buckets[weekHour(T)]).toEqual(slice.markets.M1.buckets[weekHour(T)]);
    expect(merged.markets.M1.last).toEqual({ spread: 9, at: T + 60_000 });
    expect(merged.markets.NEW.last?.spread).toBe(2);
    // Other hours are untouched.
    const other = weekHour(T - 5 * 3_600_000);
    expect(merged.markets.M1.buckets[other]).toEqual(full.markets.M1.buckets[other]);
  });

  it("syncs with the full model when missing, on a new hour, or every 10 minutes", () => {
    const slice = nowSlice(fullModel(), T);
    expect(nowNeedsSync(null, T)).toBe(true);
    expect(nowNeedsSync(slice, T + 5 * 60_000)).toBe(false);
    expect(nowNeedsSync(slice, T + 10 * 60_000)).toBe(true);
    expect(nowNeedsSync(slice, T + 45 * 60_000)).toBe(true); // 11:05, a new hour
  });
});
