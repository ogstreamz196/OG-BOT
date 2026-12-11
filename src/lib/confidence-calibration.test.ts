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

  describe("backtest fallback when live trades are thin (the Boss, 2026-12-11)", () => {
    it("sizes down a band the backtest shows winning only 25%", () => {
      // 92% has too few live trades; the backtest band (15/60 = 25%) stands in.
      expect(calibratedConfidence(rows, 92, { n: 60, tp1: 15 })).toBe(55);
    });
    it("sizes up a band the backtest shows winning 65%", () => {
      expect(calibratedConfidence(rows, 92, { n: 40, tp1: 26 })).toBe(90);
    });
    it("ignores a backtest band that is itself too small", () => {
      expect(calibratedConfidence(rows, 92, { n: 10, tp1: 3 })).toBe(92);
    });
    it("still prefers the account's own trades when it has enough", () => {
      // 86% has 40 live trades at 40% win → 61; the backtest is not consulted.
      expect(calibratedConfidence(rows, 86, { n: 60, tp1: 60 })).toBe(61);
    });
  });
});
