import { describe, expect, it } from "vitest";
import { biasFlipped, rebiasDue } from "./trade-signal-outcome";

// The Boss, 2026-12-02: bitcoin trades on the 5-minute chart; when each 5 minutes is up, re-read the bias and
// close the trade if it has turned.
describe("bitcoin's 5-minute re-check", () => {
  const t = (hhmm: string) => Date.parse(`2026-12-02T${hhmm}:00Z`);
  it("waits a full 5 minutes in the trade, then judges each finished 5-minute candle once", () => {
    // In at 10:02: nothing due at 10:06 (the 10:00 candle started before the entry).
    expect(rebiasDue({ enteredAt: t("10:02"), checkedAt: null, now: t("10:06") })).toBeNull();
    // At 10:11 the 10:05 candle has finished: judge it.
    expect(rebiasDue({ enteredAt: t("10:02"), checkedAt: null, now: t("10:11") })).toBe(t("10:05"));
    // Already judged: nothing until the next one finishes.
    expect(rebiasDue({ enteredAt: t("10:02"), checkedAt: t("10:05"), now: t("10:13") })).toBeNull();
    expect(rebiasDue({ enteredAt: t("10:02"), checkedAt: t("10:05"), now: t("10:15") })).toBe(t("10:10"));
    expect(rebiasDue({ enteredAt: null, checkedAt: null, now: t("10:15") })).toBeNull();
  });
  it("closes only when the bias points the other way (ranging isn't a flip)", () => {
    expect(biasFlipped("BUY", "bearish")).toBe(true);
    expect(biasFlipped("SELL", "bullish")).toBe(true);
    expect(biasFlipped("BUY", "bullish")).toBe(false);
    expect(biasFlipped("BUY", "ranging")).toBe(false);
    expect(biasFlipped("SELL", null)).toBe(false);
  });
});
