import { describe, expect, it } from "vitest";
import {
  heldBySession,
  marketRecords,
  parseRecTap,
  recordsCard,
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

describe("daily records report", () => {
  const base = (rows: import("./market-record").MarketRecord[], overrides = {}) => ({
    at: at(9, 26),
    days: 30,
    rows,
    overrides,
  });
  const good = {
    m: "GBPCAD",
    s: "london" as const,
    n: 40,
    w: 30,
    e: 0.3,
    old: 0.2,
    recent: 0.4,
    v: "good" as const,
  };
  const bad = {
    m: "USDZAR",
    s: "london" as const,
    n: 40,
    w: 8,
    e: -0.4,
    old: -0.3,
    recent: -0.5,
    v: "bad" as const,
  };
  const now = Date.parse(at(9, 26));

  it("the Boss's calls win over the record", () => {
    expect(heldBySession(base([bad], { "USDZAR|london": "on" }), "USDZAR", now)).toBeNull();
    expect(heldBySession(base([good], { "GBPCAD|london": "off" }), "GBPCAD", now)).toMatch(
      /switched off/,
    );
    expect(provenNow(base([good], { "GBPCAD|london": "off" }), new Set(), now)).toEqual([]);
    expect(
      provenNow(base([{ ...bad, v: "neutral" }], { "USDZAR|london": "on" }), new Set(), now),
    ).toEqual(["USDZAR"]);
  });
  it("builds the card with allow, stop and undo buttons and what changed", () => {
    const card = recordsCard(
      base([good, bad], { "AUDCAD|asia": "off" }),
      { "GBPCAD|london": "neutral" },
      now,
    );
    expect(card.text).toContain("GBPCAD London +0.30R (40 trades, 75% won)");
    expect(card.text).toContain("USDZAR London -0.40R");
    expect(card.text).toContain("✅ now proven: GBPCAD London");
    expect(card.text).toContain("AUDCAD asia: switched off");
    const data = card.buttons.flat().map((b) => b.callback_data);
    expect(data).toEqual([
      "pc:rec:auto:AUDCAD:asia",
      "pc:rec:on:USDZAR:london",
      "pc:rec:off:GBPCAD:london",
      "pc:rec:show",
    ]);
    expect(data.every((d) => d.length <= 64)).toBe(true);
    expect(recordsCard(null, null).text).toContain("Nothing yet");
  });
  it("reads taps safely", () => {
    expect(parseRecTap("pc:rec:on:GBPCAD:london")).toEqual({
      kind: "on",
      market: "GBPCAD",
      session: "london",
    });
    expect(parseRecTap("pc:rec:show")).toBeNull();
    expect(parseRecTap("pc:rec:on:gbp;x:london")).toBeNull();
    expect(parseRecTap("pc:rec:on:GBPCAD:mars")).toBeNull();
  });
});
