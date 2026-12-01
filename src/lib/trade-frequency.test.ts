import { describe, expect, it } from "vitest";
import { frequencyByFlood } from "./trade-frequency";

const NOW = Date.parse("2026-11-30T12:00:00Z");
const at = (daysAgo: number) => new Date(NOW - daysAgo * 86_400_000).toISOString();

describe("frequencyByFlood", () => {
  it("counts trades per day with and without flood, over the last week", () => {
    const out = frequencyByFlood(
      [
        { flood: true, created_at: at(1) },
        { flood: true, created_at: at(2) },
        { flood: false, created_at: at(3) },
        { flood: null, created_at: at(4) },
        { flood: true, created_at: at(10) }, // older than a week: left out
      ],
      NOW,
      7,
    );
    expect(out.flood).toEqual({ count: 2, perDay: 0.29 });
    expect(out.normal).toEqual({ count: 2, perDay: 0.29 });
  });
});
