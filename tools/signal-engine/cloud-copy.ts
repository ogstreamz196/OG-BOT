// The PC's copy of the cloud database (the Boss, 2026-12-09: "Let it synch with all db").
// - Live: the signal tables the desktop app shows are copied into <Data>\Cloud-Copy\cloud.db every hour, or once a
//   day while the signals are off
//   (only what changed: by updated_at, or the last 3 days by created_at, plus one full refresh a day), so the
//   app reads the PC's disk instead of the cloud.
// - Nightly: every table in the cloud goes to <Data>\Backups\Cloud-Nightly\<date>\<table>.jsonl.gz (newest
//   14 nights kept). The shadow trades are skipped there: the PC's own signals.db has them all.
// Settings that hold keys or tokens are never copied to the PC's disk. Reads only: nothing in the cloud changes.
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { createGzip } from "node:zlib";
import { createRequire } from "node:module";
import {
  ensureCopyTable,
  localFrom,
  upsertRows,
  type SqlDb,
  type TableSpec,
} from "../../src/lib/local-table";
import { KEEP, oldCopies, type DataPaths } from "../../src/lib/signal-engine-layout";

type Log = (line: string) => void;
type Cloud = (rel: string) => any;

/** The tables OG B0T Control shows, kept live on the PC. */
export const LIVE_TABLES = [
  "trade_signals",
  "signal_results",
  "mt5_trades",
  "signal_broadcasts",
  "signal_learn_samples",
  "signal_chat_messages",
  "site_content",
];
/** Every table in the cloud, listed from the database types when the engine is built (build.mjs). */
declare const __OG_TABLES__: string[] | undefined;
export const ALL_TABLES: string[] =
  typeof __OG_TABLES__ !== "undefined" && __OG_TABLES__.length ? __OG_TABLES__ : LIVE_TABLES;
/** Kept on the PC itself (local-db.ts), so not copied again. */
const PC_TABLES = new Set(["signal_shadows"]);

const CHECK_EVERY_MS = 5 * 60_000;
/** Once an hour while the signals run, once a day while they're off (the Boss, 2026-12-27: "just the odd daily synch"). */
const LIVE_EVERY_MS = 60 * 60_000;
const QUIET_EVERY_MS = 24 * 60 * 60_000;
const PAGE = 1000;
const RECENT_MS = 3 * 86_400_000;
/** The nightly copy starts after this local hour. */
const NIGHT_HOUR = 3;

type Plan = { key: string | null; mode: "updated" | "created" | "full" };

export type CloudCopy = {
  /** `from(table)` on the PC's copy, or null while that table hasn't been copied yet. */
  from(rel: string): unknown | null;
  stats(): { tables: number; mb: number; liveAt: string | null; nightlyAt: string | null };
};

export async function startCloudCopy(opts: {
  paths: DataPaths;
  log: Log;
  cloud: Cloud;
  isSecretKey: (k: string) => boolean;
  /** Signals off with nothing live (signals-off.ts). */
  quiet?: () => Promise<boolean>;
}): Promise<CloudCopy | null> {
  const { paths, log, cloud } = opts;
  let db: SqlDb;
  const file = path.join(paths.cloudCopy, "cloud.db");
  try {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
      DatabaseSync: new (f: string) => SqlDb;
    };
    mkdirSync(paths.cloudCopy, { recursive: true });
    db = new DatabaseSync(file);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;");
    db.exec("CREATE TABLE IF NOT EXISTS _meta (k TEXT PRIMARY KEY, v TEXT)");
  } catch {
    log("cloud copy unavailable (Node too old?): the desktop app reads the cloud");
    return null;
  }
  const getMeta = (k: string) =>
    (db.prepare("SELECT v FROM _meta WHERE k = ?").get(k) as { v: string } | undefined)?.v ?? null;
  const setMeta = (k: string, v: string) =>
    db
      .prepare("INSERT INTO _meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
      .run(k, v);

  const specs = new Map<string, TableSpec>();
  const plans = new Map<string, Plan>();
  const clean = (t: string, rows: Record<string, unknown>[]) =>
    t === "site_content" ? rows.filter((r) => !opts.isSecretKey(String(r.key ?? ""))) : rows;

  /** How to copy a table, from one of its rows. */
  async function plan(t: string): Promise<Plan | null> {
    const known = plans.get(t);
    if (known) return known;
    const { data, error } = await cloud(t).select("*").limit(1);
    if (error) return null;
    const row = ((data ?? [])[0] ?? {}) as Record<string, unknown>;
    const key = "id" in row ? "id" : "key" in row ? "key" : null;
    const p: Plan = {
      key,
      mode: "updated_at" in row ? "updated" : "created_at" in row ? "created" : "full",
    };
    if ((data ?? []).length) plans.set(t, p); // an empty table is looked at again next time
    return p;
  }

  async function pages(
    t: string,
    build: (from: number, to: number) => any,
    each: (rows: Record<string, unknown>[]) => void | Promise<void>,
  ) {
    for (let page = 0; page < 1000; page++) {
      const { data, error } = await build(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error(`${t}: ${error.message}`);
      const rows = (data ?? []) as Record<string, unknown>[];
      if (rows.length) await each(rows);
      if (rows.length < PAGE) return;
    }
  }

  function write(t: string, p: Plan, rows: Record<string, unknown>[]) {
    const kept = clean(t, rows);
    if (!kept.length) return;
    const spec = ensureCopyTable(db, t, kept, p.key);
    specs.set(t, spec);
    upsertRows(db, spec, kept);
  }

  /** Copies one table's changes (or all of it when `full`). */
  async function copyTable(t: string, full: boolean) {
    const p = await plan(t);
    if (!p) return;
    const markKey = `mark:${t}`;
    const mark = getMeta(markKey);
    const col = p.mode === "updated" ? "updated_at" : "created_at";
    let since: string | null = null;
    if (!full && mark && p.mode === "updated")
      since = new Date(Date.parse(mark) - 10 * 60_000).toISOString();
    else if (!full && mark && p.mode === "created")
      since = p.key ? new Date(Date.now() - RECENT_MS).toISOString() : mark;
    else if (!full && mark) return; // no times to go by: the daily full refresh covers it
    // A table with no key can only be added to; it's never refreshed in full (that would double it).
    if (full && !p.key && mark) return;
    let newest = mark;
    await pages(
      t,
      (a, b) => {
        let qb = cloud(t).select("*");
        if (since) qb = p.key ? qb.gte(col, since) : qb.gt(col, since);
        if (p.mode !== "full") qb = qb.order(col, { ascending: true });
        if (p.key) qb = qb.order(p.key, { ascending: true });
        return qb.range(a, b);
      },
      (rows) => {
        write(t, p, rows);
        for (const r of rows) {
          const v = r[col];
          if (typeof v === "string" && (!newest || Date.parse(v) > Date.parse(newest))) newest = v;
        }
      },
    );
    setMeta(markKey, newest ?? new Date().toISOString());
  }

  async function live() {
    const today = new Date().toISOString().slice(0, 10);
    const full = getMeta("full_day") !== today;
    for (const t of LIVE_TABLES) {
      try {
        await copyTable(t, full);
      } catch (e) {
        log(`cloud copy ${t}: ${(e as Error).message}`);
      }
    }
    if (full) setMeta("full_day", today);
    setMeta("live_at", new Date().toISOString());
  }

  /** Every table, tonight, as gzip JSON lines. */
  async function nightly() {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    if (now.getHours() < NIGHT_HOUR || getMeta("nightly_day") === day) return;
    const dir = path.join(paths.cloudNightly, day);
    mkdirSync(dir, { recursive: true });
    const summary: string[] = [];
    for (const t of ALL_TABLES) {
      if (PC_TABLES.has(t)) continue;
      try {
        const p = await plan(t);
        if (!p) {
          summary.push(`${t}: not readable`);
          continue;
        }
        const out = createGzip();
        const done = new Promise<void>((ok, bad) => {
          const f = createWriteStream(path.join(dir, `${t}.jsonl.gz`));
          f.on("finish", () => ok());
          f.on("error", bad);
          out.pipe(f);
        });
        let n = 0;
        const order =
          p.key ??
          (p.mode === "updated" ? "updated_at" : p.mode === "created" ? "created_at" : null);
        await pages(
          t,
          (a, b) => {
            let qb = cloud(t).select("*");
            if (order) qb = qb.order(order, { ascending: true });
            return qb.range(a, b);
          },
          (rows) => {
            for (const r of clean(t, rows)) out.write(`${JSON.stringify(r)}\n`);
            n += rows.length;
          },
        );
        out.end();
        await done;
        summary.push(`${t}: ${n} rows`);
      } catch (e) {
        summary.push(`${t}: failed (${(e as Error).message})`);
      }
    }
    writeFileSync(path.join(dir, "_summary.txt"), `${now.toISOString()}\n${summary.join("\n")}\n`);
    setMeta("nightly_day", day);
    setMeta("nightly_at", now.toISOString());
    // Older nights go; the newest KEEP.cloudNightly stay (the cloud itself and the hub's copies keep everything).
    for (const old of oldCopies(
      readdirSync(paths.cloudNightly),
      /^\d{4}-\d{2}-\d{2}$/,
      KEEP.cloudNightly,
    ))
      rmSync(path.join(paths.cloudNightly, old), { recursive: true, force: true });
    log(`nightly cloud copy ${day}: ${summary.length} tables`);
  }

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const age = Date.now() - (Date.parse(getMeta("live_at") ?? "") || 0);
      if (age >= LIVE_EVERY_MS && (age >= QUIET_EVERY_MS || !(await opts.quiet?.()))) await live();
      await nightly();
    } catch (e) {
      log(`cloud copy failed: ${(e as Error).message}`);
    } finally {
      busy = false;
    }
  };
  void tick();
  setInterval(() => void tick(), CHECK_EVERY_MS).unref();

  return {
    from(rel) {
      const spec = specs.get(rel) ?? loadSpec(rel);
      return spec ? localFrom(db, spec) : null;
    },
    stats() {
      let mb = 0;
      try {
        mb = statSync(file).size / 1_048_576;
        if (existsSync(`${file}-wal`)) mb += statSync(`${file}-wal`).size / 1_048_576;
      } catch {
        /* unknown */
      }
      return {
        tables: specs.size,
        mb: Math.round(mb * 10) / 10,
        liveAt: getMeta("live_at"),
        nightlyAt: getMeta("nightly_at"),
      };
    },
  };

  /** A table copied on an earlier run (its shape is in `_cols`). */
  function loadSpec(rel: string): TableSpec | null {
    try {
      const cols = db.prepare("SELECT col, type FROM _cols WHERE tbl = ?").all(rel) as {
        col: string;
        type: TableSpec["cols"][string];
      }[];
      if (!cols.length) return null;
      const names = cols.map((c) => c.col);
      const spec: TableSpec = {
        name: rel,
        key: names.includes("id") ? "id" : names.includes("key") ? "key" : "",
        cols: Object.fromEntries(cols.map((c) => [c.col, c.type])),
      };
      specs.set(rel, spec);
      return spec;
    } catch {
      return null;
    }
  }
}
