import { describe, expect, it } from "vitest";
import { calibratedConfidence } from "./confidence-calibration";

const band = (c: number, n: number, wins: number) =>
  Array.from({ length: n }, (_, i) => ({ confidence_pct: c, profit: i < wins ? 3 : -3 }));

describe("confidence from results (the Boss, 2026-12-10)", () => {
  const rows = [...band(85, 40, 16), ...band(75, 40, 28), ...band(90, 5, 5)];
  it("sizes an 85% signal that wins 40% near the smallest lot", () => {
    expect(calibratedConfidence(rows, 86)).toBe(61);
  });
  it("sizes a 75% signal that wins 70% at the biggest lot", () => {
    expect(calibratedConfidence(rows, 77)).toBe(90);
  });
  it("keeps the score when its band has too few trades", () => {
    expect(calibratedConfidence(rows, 92)).toBe(92);
    expect(calibratedConfidence(rows, null)).toBeNull();
  });
});
