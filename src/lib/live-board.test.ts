import { describe, expect, it } from "vitest";
import { biasOf, pctOf, signedPct, ukDayStart } from "./live-board";

describe("live stream page helpers", () => {
  it("formats signed percentages", () => {
    expect(signedPct(2.44)).toBe("+2.4%");
    expect(signedPct(-0.75)).toBe("-0.7%");
    expect(signedPct(null)).toBe("—");
  });
  it("reads the bias: clean trends lean, anything else is ranging", () => {
    expect(biasOf({ direction: "BUY", quality: "Clean", confidencePct: 81.6, verdict: "trade" }).side).toBe("Bullish");
    expect(biasOf({ direction: "SELL", quality: "Clean", confidencePct: 70, verdict: "wait" }).side).toBe("Bearish");
    expect(biasOf({ direction: "BUY", quality: "Choppy", confidencePct: 55, verdict: "wait" }).side).toBe("Ranging");
    expect(biasOf({ direction: "BUY", quality: "Clean", confidencePct: 81.6, verdict: "trade" }).confidencePct).toBe(82);
  });
  it("shows a result as a % of the balance it was taken on", () => {
    expect(pctOf(5, 100)).toBe(5);
    expect(pctOf(5, 0)).toBe(0);
  });
  it("starts the day at UK midnight", () => {
    // 2026-12-09 13:00 UTC is 13:00 in London (winter).
    expect(ukDayStart(Date.UTC(2026, 11, 9, 13, 0, 0))).toBe(Date.UTC(2026, 11, 9, 0, 0, 0));
    // 2026-07-01 12:00 UTC is 13:00 in London (summer): the day began at 23:00 UTC.
    expect(ukDayStart(Date.UTC(2026, 6, 1, 12, 0, 0))).toBe(Date.UTC(2026, 5, 30, 23, 0, 0));
  });
});
