import { describe, expect, it } from "vitest";
import { backupDue, HEAVY_TURNS, heavyTurn, sweepDue, SWEEP_EVERY_MS } from "./cron-turns";

const at = (min: number) => Date.UTC(2026, 11, 6, 10, 0) + min * 60_000 + 15_000;

describe("the minute jobs take turns", () => {
  it("one heavy study a minute, each once every four minutes", () => {
    const seen = [0, 1, 2, 3].map((m) => heavyTurn(at(m)));
    expect(new Set(seen).size).toBe(HEAVY_TURNS.length);
    expect(heavyTurn(at(4))).toBe(heavyTurn(at(0)));
  });

  it("the backup runs once every five minutes", () => {
    const due = Array.from({ length: 20 }, (_, m) => backupDue(at(m))).filter(Boolean);
    expect(due).toHaveLength(4);
  });

  it("the full sweep copies a page every 30 minutes, and straight away the first time", () => {
    const now = at(0);
    expect(sweepDue(undefined, now)).toBe(true);
    expect(sweepDue(new Date(now - 60_000).toISOString(), now)).toBe(false);
    expect(sweepDue(new Date(now - SWEEP_EVERY_MS).toISOString(), now)).toBe(true);
  });
});
