// Read-only extras for the #681 review on the Intel PC: engine status and practice diagnostics. Totals only:
// no tickets, account numbers, keys or raw rows. Opens both databases read-only with query_only on.
import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [, , dataDir, statusFile, start = "2026-12-20T00:00:00Z", end = "2026-12-25T00:00:00Z"] = process.argv;
const out = {};
const open = (f) => {
  const db = new DatabaseSync(f, { readOnly: true });
  db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=3000");
  return db;
};
const safe = (name, fn) => {
  try {
    out[name] = fn();
  } catch (e) {
    out[name] = { error: String(e?.message ?? e).slice(0, 200) };
  }
};

safe("engine", () => {
  if (!existsSync(statusFile)) return { error: "no status file" };
  const s = JSON.parse(readFileSync(statusFile, "utf8").replace(/^\uFEFF/, ""));
  const brief = (x) => x && { at: x.at, ok: x.ok, ms: x.ms, note: String(x.note ?? "").slice(0, 120) };
  return { at: s.at, version: s.version, paused: s.paused, scan: brief(s.scan), watch: brief(s.watch) };
});

const sig = join(dataDir, "Database", "signals.db");
safe("practice", () => {
  const db = open(sig);
  try {
    const cols = db.prepare("SELECT name FROM pragma_table_info('signal_shadows')").all().map((r) => r.name);
    const has = (c) => cols.includes(c);
    const p = { first: start, last: end };
    const base = `FROM signal_shadows WHERE reason='practice' AND created_at>=:first AND created_at<:last`;
    const all = db
      .prepare(
        `SELECT outcome, count(*) n, avg(CASE WHEN pip>0 AND entry<>stop THEN pips*pip/abs(entry-stop) END) mean_r,
          min(CASE WHEN pip>0 AND entry<>stop THEN pips*pip/abs(entry-stop) END) min_r ${base} GROUP BY outcome`,
      )
      .all(p);
    const tp = has("tp")
      ? db
          .prepare(
            `SELECT count(*) n, avg(abs(tp-entry)/abs(entry-stop)) mean_tp_r,
              sum(CASE WHEN abs(tp-entry)/abs(entry-stop) BETWEEN 0.7 AND 0.8 THEN 1 ELSE 0 END) near_075
             ${base} AND entry<>stop AND tp IS NOT NULL`,
          )
          .get(p)
      : "no tp column";
    // A loss whose last judged candle is the fill candle (within one minute) was stopped on that candle. Approximate:
    // last_candle_at is the last candle read when it closed.
    const sameCandle =
      has("entered_at") && has("last_candle_at")
        ? db
            .prepare(
              `SELECT count(*) losses,
                sum(CASE WHEN unixepoch(last_candle_at,'subsec')-unixepoch(entered_at,'subsec') < 60 THEN 1 ELSE 0 END) on_fill_candle
               ${base} AND outcome='loss' AND entered_at IS NOT NULL AND last_candle_at IS NOT NULL`,
            )
            .get(p)
        : "no entered_at/last_candle_at columns";
    const byFrame = has("timeframe")
      ? db
          .prepare(
            `SELECT timeframe, count(*) n, sum(CASE WHEN outcome='win' THEN 1 ELSE 0 END) wins ${base}
             AND outcome IN ('win','loss','flat') GROUP BY timeframe ORDER BY timeframe`,
          )
          .all(p)
      : [];
    const last = db.prepare("SELECT max(created_at) newest FROM signal_shadows WHERE reason='practice'").get();
    return { window: [start, end], byOutcome: all, target: tp, sameCandle, byFrame, newestPractice: last.newest };
  } finally {
    db.close();
  }
});

const cloud = join(dataDir, "Cloud-Copy", "cloud.db");
safe("bigLosses", () => {
  const db = open(cloud);
  try {
    return db
      .prepare(
        `SELECT strategy, market, order_type, round(profit,2) profit, closed_at, opened_at,
          round((julianday(closed_at)-julianday(opened_at))*1440,1) mins,
          CASE WHEN error LIKE '%loss cap%' THEN 'cap' ELSE '' END cap
         FROM mt5_trades WHERE status='closed' AND profit < -30 AND strategy IS NOT NULL ORDER BY closed_at`,
      )
      .all();
  } finally {
    db.close();
  }
});

console.log(JSON.stringify(out, null, 2));
