import test from "node:test";
import assert from "node:assert/strict";
import { replay } from "./replay.mjs";
const split = "2026-12-20T00:00:00Z";
const row = (profit, day = 19, direction = "SELL") => ({
  strategy: "signal",
  market: "XAUUSD",
  direction,
  opened_at: `2026-12-${day} 00:00:00+00`,
  closed_at: `2026-12-${day}T00:12:00Z`,
  profit,
});
const bad = Array.from({ length: 8 }, () => row(-1));
test("training is frozen, no later close or crossing trade can supply the eighth loss", () => {
  const x = replay(
    [...bad.slice(1), { ...row(-2), closed_at: split }, row(-1, 20), row(-1, 21)],
    split,
  );
  assert.equal(x.crossing, 1);
  assert.equal(x.blocked.count, 0);
  assert.equal(x.training.count, 7);
});
test("separate market, direction and strategy, with a loss despite a high win rate", () => {
  const train = [...Array.from({ length: 7 }, () => row(1)), row(-12)];
  const held = [
    row(-3, 20),
    row(2, 20, "BUY"),
    { ...row(1, 21), market: "BTCUSD" },
    { ...row(2, 22), strategy: "grid" },
  ];
  const x = replay([...held, ...train], split);
  assert.equal(x.blocked.count, 1);
  assert.equal(x.candidate.pnl, 5);
  assert.equal(x.baseline.closedDrawdown, 3);
  assert.equal(x.assessment, "paper review only");
});
test("reject higher win rate with worse expectancy", () => {
  const x = replay(
    [...bad, row(-1, 20), row(-1, 21), row(1, 20, "BUY"), row(-9, 22, "BUY")],
    split,
  );
  assert.ok(x.candidate.winPct > x.baseline.winPct);
  assert.ok(x.reject.includes("no expectancy gain"));
});
test("invalid rows cannot supply evidence, duplicate IDs fail closed", () => {
  const x = replay(
    [
      row(null),
      row(""),
      row("0.01"),
      { ...row(2), opened_at: null },
      { ...row(3), closed_at: row(3, 18).closed_at },
      { ...row(0), status: "pending" },
    ],
    split,
  );
  assert.equal(x.invalid, 5);
  assert.equal(x.training.pnl, 0.01);
  assert.throws(() => replay([{ id: 1 }, { id: 1 }], split));
  assert.throws(() => replay([], "2026-12-20"));
});

import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { intelReport } from "./intel.mjs";

test("Intel mirror reads only closed trades and does not export ticket, ID or raw trades", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "intel-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "Cloud-Copy"));
  const db = new DatabaseSync(join(dir, "Cloud-Copy", "cloud.db"));
  db.exec(
    "CREATE TABLE mt5_trades(id TEXT, strategy TEXT,market TEXT,direction TEXT,opened_at TEXT,closed_at TEXT,profit REAL,status TEXT,ticket TEXT)",
  );
  const insert = db.prepare("INSERT INTO mt5_trades VALUES(?,?,?,?,?,?,?,?,?)");
  for (const [id, status, strategy] of [
    ["private1", "closed", "signal"],
    ["private2", "open", "signal"],
    ["private3", "closed", null],
  ]) {
    const r = row(-31, 21);
    insert.run(
      id,
      strategy,
      r.market,
      r.direction,
      r.opened_at,
      r.closed_at,
      r.profit,
      status,
      "secret",
    );
  }
  db.close();
  const report = intelReport(dir, split);
  assert.equal(report.closed, 2);
  assert.equal(report.untagged, 1);
  assert.equal(report.baseline.count, 1);
  assert.equal(report.atOrBelowMinus30, 2);
  assert.doesNotMatch(JSON.stringify(report), /private|secret/);
});

import { practiceReport } from "./practice.mjs";
test("paper candidate ignores duplicate moves, withheld setups, and late training outcomes", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "practice-fixture-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "Database"));
  const db = new DatabaseSync(join(dir, "Database", "signals.db"));
  db.exec(
    "CREATE TABLE signal_shadows(key TEXT, market TEXT,direction TEXT,timeframe TEXT,created_at TEXT,closed_at TEXT,outcome TEXT,pips REAL,pip REAL,entry REAL,stop REAL,reason TEXT)",
  );
  const insert = db.prepare(
    "INSERT INTO signal_shadows VALUES(?,?,'BUY','5M',?,?,?, ?,1,100,99,?)",
  );
  const at = Date.parse(split);
  const stamp = (ms) => new Date(ms).toISOString();
  for (const market of ["A", "B"]) {
    for (let i = 1; i <= 30; i++) {
      const ms = at - i * 6 * 3600000;
      insert.run(
        String(i),
        market,
        stamp(ms),
        stamp(market === "B" && i === 1 ? at + 1 : ms + 60000),
        "win",
        1,
        "practice",
      );
    }
    insert.run("first", market, stamp(at), stamp(at + 60000), "loss", -1, "practice");
    insert.run("later", market, stamp(at + 10000), stamp(at + 80000), "win", 1, "practice");
    insert.run("blocked", market, stamp(at + 3600000), stamp(at + 3680000), "win", 1, "floor");
  }
  db.close();
  const report = practiceReport(dir, split, stamp(at + 86400000));
  assert.equal(report.coverage.groups_with_30, 1);
  assert.deepEqual(
    report.watchlist.map((r) => r.market),
    ["A"],
  );
  assert.equal(report.results[0].signals, 2);
  assert.equal(report.results[1].signals, 1);
  assert.equal(report.results[1].stressed_mean_r, -1.05);
});
