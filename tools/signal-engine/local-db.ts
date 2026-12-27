// OG SIGNAL ENGINE stage 2: the signals' learning data lives on the PC (<Data>\Database\signals.db).
// Every `admin.from("signal_shadows")` in the engine (the scan, the trade watch, the learners, the desktop app)
// goes to this file instead of the cloud. The cloud's own rows stay where they are (nothing is ever deleted):
// they are copied in at every start, then hourly or daily (anything the cloud wrote while the PC was off), and the
// website gets a small summary for the Boss's signal report. If the PC's Node can't open a database file,
// nothing changes and the engine keeps using the cloud as before.
import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  SHADOWS_SPEC,
  ensureTable,
  localFrom,
  mergeRows,
  shadowSummary,
  SHADOW_SUMMARY_KEY,
  type SqlDb,
} from "../../src/lib/local-table";
import { KEEP, oldCopies, type DataPaths } from "../../src/lib/signal-engine-layout";

type Log = (line: string) => void;
type Cloud = (rel: string) => any;

// The cloud only gains rows while the PC is off, and every start copies those in. So: every hour while the signals
// run, once a day while they're off (the Boss, 2026-12-27: "just the odd daily synch").
const SYNC_EVERY_MS = 60 * 60_000;
const QUIET_SYNC_MS = 24 * 60 * 60_000;
const BACKUP_CHECK_MS = 3_600_000;
const PAGE = 1000;

export type LocalStore = {
  file: string;
  stats(): { shadows: number; mb: number; syncedAt: string | null; backupAt: string | null };
};

function openDb(file: string): SqlDb | null {
  try {
    // node:sqlite comes with Node 22.13+; older Nodes keep the cloud.
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
      DatabaseSync: new (f: string) => SqlDb;
    };
    const db = new DatabaseSync(file);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;");
    db.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT)");
    return db;
  } catch {
    return null;
  }
}

const getMeta = (db: SqlDb, k: string) =>
  (db.prepare("SELECT v FROM meta WHERE k = ?").get(k) as { v: string } | undefined)?.v ?? null;
const setMeta = (db: SqlDb, k: string, v: string) =>
  db
    .prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v")
    .run(k, v);

/**
 * Opens the PC's database and sends the engine's shadow queries to it. `SupabaseClient` is the class
 * the database client is built from (its `from` is swapped for the tables kept here).
 */
export async function startLocalStore(opts: {
  paths: DataPaths;
  log: Log;
  SupabaseClient: { prototype: { from: (rel: string) => unknown } };
  admin: { from: (rel: string) => any };
  periods: readonly number[];
  retired: string[];
  /** Signals off with nothing live (signals-off.ts). */
  quiet?: () => Promise<boolean>;
}): Promise<LocalStore | null> {
  for (const d of [opts.paths.database, opts.paths.daily, opts.paths.weekly])
    mkdirSync(d, { recursive: true });
  const file = path.join(opts.paths.database, "signals.db");
  const db = openDb(file);
  if (!db) {
    opts.log("local database unavailable (Node too old?): learning data stays in the cloud");
    return null;
  }
  ensureTable(db, SHADOWS_SPEC);

  const proto = opts.SupabaseClient.prototype;
  const cloudFrom = proto.from;
  const cloud: Cloud = (rel) => cloudFrom.call(opts.admin, rel);

  // Copy the cloud's rows in (all of them the first time, then from just before the newest seen).
  async function sync(): Promise<number> {
    const mark = getMeta(db!, "cloud_mark");
    const since = mark
      ? new Date(Date.parse(mark) - 3_600_000).toISOString()
      : "1970-01-01T00:00:00Z";
    let changed = 0;
    let newest = mark;
    for (let page = 0; page < 500; page++) {
      const { data, error } = await cloud(SHADOWS_SPEC.name)
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .order("key", { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as Record<string, unknown>[];
      changed += mergeRows(db!, SHADOWS_SPEC, rows);
      const last = rows.at(-1)?.created_at;
      if (last) newest = String(last);
      if (rows.length < PAGE) break;
    }
    if (newest) setMeta(db!, "cloud_mark", newest);
    setMeta(db!, "synced_at", new Date().toISOString());
    return changed;
  }

  // The first copy happens before the swap, so the learners never see a half-empty table.
  try {
    const n = await sync();
    opts.log(`local database ready: ${n} shadow rows copied from the cloud`);
  } catch (e) {
    if (!getMeta(db, "synced_at")) {
      opts.log(
        `first copy from the cloud failed (${(e as Error).message}): staying on the cloud for now`,
      );
      return null;
    }
    opts.log(`cloud copy failed (${(e as Error).message}): using what the PC already has`);
  }

  proto.from = function (this: unknown, rel: string) {
    return rel === SHADOWS_SPEC.name ? localFrom(db, SHADOWS_SPEC) : cloudFrom.call(this, rel);
  };

  async function summary() {
    try {
      const s = shadowSummary(db!, opts.periods, opts.retired);
      await cloud("site_content").upsert(
        { key: SHADOW_SUMMARY_KEY, value: JSON.stringify(s), updated_at: s.at },
        { onConflict: "key" },
      );
    } catch (e) {
      opts.log(`shadow summary failed: ${(e as Error).message}`);
    }
  }

  // Copies of the whole file: one a day in Backups\Daily (newest 14 kept) and one a week in Backups\Weekly
  // (newest 12 kept), so a bad disk write can't lose the history. Checked every hour.
  function backup() {
    const day = new Date().toISOString().slice(0, 10);
    const copy = (dir: string, name: string) => {
      mkdirSync(dir, { recursive: true });
      const out = path.join(dir, name);
      if (!existsSync(out)) db!.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`);
    };
    try {
      copy(opts.paths.daily, `signals-${day}.db`);
      const weeks = readdirSync(opts.paths.weekly).filter((f) =>
        /^signals-week-\d{4}-\d{2}-\d{2}\.db$/.test(f),
      );
      const lastWeek = weeks.sort().at(-1)?.slice(13, 23);
      if (!lastWeek || Date.now() - Date.parse(lastWeek) >= 7 * 86_400_000)
        copy(opts.paths.weekly, `signals-week-${day}.db`);
      setMeta(db!, "backup_at", new Date().toISOString());
      // Old copies only; the live file keeps everything.
      for (const [dir, re, keep] of [
        [opts.paths.daily, /^signals-\d{4}-\d{2}-\d{2}\.db$/, KEEP.daily],
        [opts.paths.weekly, /^signals-week-\d{4}-\d{2}-\d{2}\.db$/, KEEP.weekly],
      ] as const)
        for (const f of oldCopies(readdirSync(dir), re, keep)) unlinkSync(path.join(dir, f));
    } catch (e) {
      opts.log(`backup failed: ${(e as Error).message}`);
    }
  }

  void summary();
  backup();
  setInterval(() => {
    void (async () => {
      const age = Date.now() - (Date.parse(getMeta(db!, "synced_at") ?? "") || 0);
      if (age < QUIET_SYNC_MS && (await opts.quiet?.())) return;
      const n = await sync();
      if (n) opts.log(`${n} shadow rows picked up from the cloud`);
      await summary();
    })().catch((e) => opts.log(`cloud copy failed: ${(e as Error).message}`));
  }, SYNC_EVERY_MS).unref();
  setInterval(backup, BACKUP_CHECK_MS).unref();

  return {
    file,
    stats() {
      let mb = 0;
      try {
        mb = statSync(file).size / 1_048_576;
        if (existsSync(`${file}-wal`)) mb += statSync(`${file}-wal`).size / 1_048_576;
      } catch {
        /* size unknown */
      }
      const n = (
        db.prepare(`SELECT COUNT(*) AS n FROM ${SHADOWS_SPEC.name}`).get() as { n: number }
      ).n;
      return {
        shadows: Number(n),
        mb: Math.round(mb * 10) / 10,
        syncedAt: getMeta(db, "synced_at"),
        backupAt: getMeta(db, "backup_at"),
      };
    },
  };
}
