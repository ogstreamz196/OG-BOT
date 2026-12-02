import { describe, expect, it } from "vitest";
import { hourlyDue, strongestPlan, tagHourly } from "./signal-broadcast.server";

// The Boss, 2026-12-02: "it should still at least do minimum 1 signal per hour on any mode".
describe("the hourly signal", () => {
  const t = (hhmm: string) => Date.parse(`2026-12-02T${hhmm}:00Z`);
  it("is due once nothing has gone to the group for an hour (counting from a purge too)", () => {
    expect(hourlyDue(t("09:00"), null, t("09:59"))).toBe(false);
    expect(hourlyDue(t("09:00"), null, t("10:00"))).toBe(true);
    expect(hourlyDue(null, null, t("10:00"))).toBe(true);
    expect(hourlyDue(t("08:00"), t("09:30"), t("10:00"))).toBe(false);
  });
  it("picks the strongest real trade, never a bias call", () => {
    const r = (pct: number, bias = false) => ({ plan: { confidencePct: pct, feeds: { bias } } });
    expect(
      strongestPlan([r(60), null, r(72), r(90, true), { plan: undefined }])?.plan?.confidencePct,
    ).toBe(72);
    expect(strongestPlan([null, r(80, true)])).toBeNull();
  });
  it("says it's the hourly pick on the card", () => {
    expect(tagHourly("card")).toMatch(/⏰ Hourly pick/);
  });
});
