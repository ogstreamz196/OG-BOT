import { describe, expect, it } from "vitest";
import { addDue, ladderStop, ladderTp, ladderWorstUsd, shouldStart, type Ladder } from "./dca-rules";

const base = {
  direction: "BUY" as const,
  entry: 3800,
  stop: 3798,
  market: "XAUUSD",
  lot: 0.01,
  spread: 0.5,
  ladderInMarket: false,
};

describe("DCA ladders (the Boss, 2026-12-10)", () => {
  it("adds up the worst case of a full ladder: 4R + 3R + 2R + R, plus four spreads", () => {
    // Gold 0.01 lot = $1 a point: (8 + 6 + 4 + 2) + 4 × 0.5 = 22.
    expect(ladderWorstUsd("XAUUSD", 0.01, 2, 0.5)).toBeCloseTo(22, 6);
  });
  it("starts only half a stop against, inside 10% of the balance, one ladder per market", () => {
    expect(shouldStart({ ...base, price: 3799.5, balance: 300 }).ok).toBe(false); // only 0.25R against
    expect(shouldStart({ ...base, price: 3799, balance: 300 }).ok).toBe(true); // 0.5R, worst 22 < 30
    expect(shouldStart({ ...base, price: 3799, balance: 150 }).ok).toBe(false); // 22 > 15
    expect(shouldStart({ ...base, price: 3799, balance: 300, ladderInMarket: true }).ok).toBe(false);
    expect(shouldStart({ ...base, price: 3799, balance: 300, market: "EURGBP" }).ok).toBe(false);
  });
  it("adds at 1R, 2R and 3R against, shares the 4R stop, and takes profit off the average", () => {
    const l: Ladder = {
      root: "1", market: "XAUUSD", symbol: "XAUUSD", direction: "BUY", entry: 3800, r: 2, lot: 0.01,
      tpMove: 3, decimals: 2, flood: true, adds: [], startedAt: "",
    };
    expect(ladderStop(l)).toBe(3792);
    expect(addDue(l, 3799)).toBe(false);
    expect(addDue(l, 3798)).toBe(true);
    const one = { ...l, adds: [{ ticket: "2", entry: 3798 }] };
    expect(addDue(one, 3797)).toBe(false);
    expect(addDue(one, 3796)).toBe(true);
    expect(ladderTp(one)).toBe(3802);
    const full = { ...l, adds: [1, 2, 3].map((i) => ({ ticket: String(i), entry: 3800 - 2 * i })) };
    expect(addDue(full, 3780)).toBe(false);
  });
});
