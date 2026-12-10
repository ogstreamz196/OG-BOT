import { describe, expect, it } from "vitest";
import { forexWeekend, pickNudge, WEEKEND_LINE } from "./og-idle-nudge.server";

// December: UK time = UTC.
const at = (iso: string) => Date.parse(iso);

describe("forexWeekend", () => {
  it("is the weekend from Friday 10pm to Sunday 10pm UK time", () => {
    expect(forexWeekend(at("2026-12-04T21:59:00Z"))).toBe(false); // Fri 9:59pm
    expect(forexWeekend(at("2026-12-04T22:00:00Z"))).toBe(true); // Fri 10pm
    expect(forexWeekend(at("2026-12-05T12:00:00Z"))).toBe(true); // Sat
    expect(forexWeekend(at("2026-12-06T21:59:00Z"))).toBe(true); // Sun 9:59pm
    expect(forexWeekend(at("2026-12-06T22:00:00Z"))).toBe(false); // Sun 10pm: forex reopens
    expect(forexWeekend(at("2026-12-08T12:00:00Z"))).toBe(false); // Tue
  });

  it("follows UK summer time", () => {
    // 13 June 2027 is a Sunday; 10pm BST is 9pm UTC.
    expect(forexWeekend(at("2027-06-13T20:59:00Z"))).toBe(true);
    expect(forexWeekend(at("2027-06-13T21:00:00Z"))).toBe(false);
  });
});

describe("pickNudge", () => {
  const first = () => 0;
  it("says why it's quiet at the weekend", () => {
    const text = pickNudge(first, 2 * 3600_000, at("2026-12-06T15:00:00Z"));
    expect(text).toContain(WEEKEND_LINE);
    expect(text).toContain("Random one for you:");
  });

  it("is unchanged on weekdays and without a time", () => {
    expect(pickNudge(first, 3600_000, at("2026-12-08T15:00:00Z"))).not.toContain(WEEKEND_LINE);
    expect(pickNudge(first)).not.toContain(WEEKEND_LINE);
  });
});
