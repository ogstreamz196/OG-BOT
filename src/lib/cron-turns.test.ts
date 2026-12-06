import { describe, expect, it } from "vitest";
import { backupDue, HEAVY_TURNS, heavyTurn, sweepDue, SWEEP_EVERY_MS } from "./cron-turns";

const at = (min: number) => Date.UTC(2026, 11, 6, 10, 0) + min * 60_000 + 15_000;

describe("the minute jobs take turns", () => {
  it("one heavy study a minute, each once every four minutes", () => {
    const seen = [0, 1, 2, 3].map((m) => heavyTurn(at(m)));
    expect(new Set(seen).size).toBe(HEAVY_TURNS.length);
    expect(heavyTurn(at(4))).toBe(heavyTurn(at(0)));
  });

  it("the backup to the hub runs only in the nightly hour (02:00-02:59 UTC), before the 03:17 R2 copy", () => {
    const day = Date.UTC(2026, 11, 6);
    const due = Array.from({ length: 24 * 60 }, (_, m) => backupDue(day + m * 60_000 + 5_000));
    expect(due.filter(Boolean)).toHaveLength(60);
    expect(backupDue(Date.UTC(2026, 11, 6, 2, 0, 5))).toBe(true);
    expect(backupDue(Date.UTC(2026, 11, 6, 2, 59, 50))).toBe(true);
    expect(backupDue(Date.UTC(2026, 11, 6, 3, 0, 5))).toBe(false);
    expect(backupDue(Date.UTC(2026, 11, 6, 10, 2, 5))).toBe(false);
  });

  it("the full sweep copies one page a run, and straight away the first time", () => {
    const now = at(0);
    expect(sweepDue(undefined, now)).toBe(true);
    expect(sweepDue(new Date(now - 10_000).toISOString(), now)).toBe(false);
    expect(sweepDue(new Date(now - SWEEP_EVERY_MS).toISOString(), now)).toBe(true);
  });
});
