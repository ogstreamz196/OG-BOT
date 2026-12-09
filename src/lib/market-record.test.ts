import { describe, expect, it } from "vitest";
import {
  heldBySession,
  marketRecords,
  parseRecords,
  provenNow,
  rowR,
  sessionOf,
  verdictOf,
} from "./market-record";

const at = (h: number, d = 1) => new Date(Date.UTC(2026, 11, d, h, 5)).toISOString();
const row = (market: string, outcome: string, created_at: string) => ({
  market,
  outcome,
  entry: 100,
  stop: 99,
  tp: 101.5,
  created_at,
});

describe("market records", () => {
  it("sorts hours into sessions", () => {
    expect(sessionOf(Date.parse(at(3)))).toBe("asia");
    expect(sessionOf(Date.parse(at(8)))).toBe("london");
    expect(sessionOf(Date.parse(at(13)))).toBe("overlap");
    expect(sessionOf(Date.parse(at(17)))).toBe("ny");
    expect(sessionOf(Date.parse(at(22)))).toBe("late");
  });
  it("scores a trade in R", () => {
    expect(rowR(row("X", "win", at(1)))).toBe(1.5);
    expect(rowR(row("X", "loss", at(1)))).toBe(-1);
    expect(rowR(row("X", "flat", at(1)))).toBe(0);
    expect(rowR(row("X", "unfilled", at(1)))).toBeNull();
    expect(rowR({ ...row("X", "win", at(1)), stop: 100 })).toBeNull();
  });
  it("needs enough trades and both halves to agree", () => {
    expect(verdictOf(10, 1, 1, 1)).toBe("learning");
    expect(verdictOf(40, 0.2, 0.3, 0.1)).toBe("good");
    expect(verdictOf(40, 0.2, 0.4, -0.1)).toBe("neutral");
    expect(verdictOf(40, -0.3, -0.2, -0.5)).toBe("bad");
    expect(verdictOf(40, -0.3, -0.5, 0.2)).toBe("neutral");
  });
  it("builds records per market and session, and gates on them", () => {
    const rows = [
      ...Array.from({ length: 40 }, (_, i) =>
        row("GBPCAD", i % 2 ? "win" : "win", at(8, 1 + (i % 25))),
      ),
      ...Array.from({ length: 40 }, (_, i) =>
        row("USDZAR", i % 4 ? "loss" : "win", at(8, 1 + (i % 25))),
      ),
      ...Array.from({ length: 5 }, () => row("AUDCAD", "win", at(3))),
    ];
    const recs = marketRecords(rows, Date.parse(at(9, 26)));
    const g = recs.rows.find((r) => r.m === "GBPCAD")!;
    expect(g).toMatchObject({ s: "london", n: 40, w: 40, e: 1.5, v: "good" });
    expect(recs.rows.find((r) => r.m === "USDZAR")!.v).toBe("bad");
    expect(recs.rows.find((r) => r.m === "AUDCAD")!.v).toBe("learning");
    const now = Date.parse(at(9, 26));
    expect(heldBySession(recs, "USDZAR", now)).toMatch(/loses in the London/);
    expect(heldBySession(recs, "USDZAR", Date.parse(at(3, 26)))).toBeNull();
    expect(heldBySession(recs, "GBPCAD", now)).toBeNull();
    expect(provenNow(recs, new Set(), now)).toEqual(["GBPCAD"]);
    expect(provenNow(recs, new Set(["GBPCAD"]), now)).toEqual([]);
  });
  it("ignores stale records", () => {
    const recs = marketRecords([], Date.parse(at(1)));
    expect(parseRecords(JSON.stringify(recs), Date.parse(at(2)))).not.toBeNull();
    expect(parseRecords(JSON.stringify(recs), Date.parse(at(1, 5)))).toBeNull();
    expect(parseRecords("nope")).toBeNull();
  });
});
