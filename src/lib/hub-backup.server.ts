// The live backup copy (the Boss, 2026-12-04, backup option A: "yes a c"). Every OG B0T table is copied
// into the OGSTREAMZ hub's og_bot_backup schema as it changes, so a second, up-to-date copy is always there
// if the main database goes down. Option C (a nightly full copy to Cloudflare R2) runs in the hub
// (og-bot-backup-r2, SUB-APPS/hub/backup.md).
//
// How it works: the minute watcher calls backupToHub during the nightly hour only (02:00-02:59 UTC, the Boss,
// 2026-12-06: the nightly Cloudflare copy only, no live copy). For each table it reads the rows changed since the
// last copy (by the table's own timestamps: updated_at, else created_at and the like) and sends them to the
// hub's og_bot_backup_upsert, which writes them into plain copies of the tables (no foreign keys, no
// triggers, so nothing fires there) and adds any column OG B0T added since. A slow sweep also re-copies
// every table page by page, which catches changes a table has no timestamp for. Nothing is ever deleted
// from the copy. Without the hub key, or with the hub down, it does nothing and picks up where it left off.

import { BACKUP_TABLES, type BackupTable, type BackupState, nextSweep } from "./hub-backup";

export { BACKUP_TABLES };

const STATE_KEY = "backup.hub.state";
/** Rows per page, pages per run (keeps each minute's run short). */
const PAGE = 500;
const SWEEP_PAGE = 1000;
const MAX_PAGES = 12;
/** Stops this long before the run's deadline, so its place is saved. */
const MARGIN_MS = 6_000;

type Admin = {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

async function loadState(admin: Admin): Promise<BackupState> {
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", STATE_KEY)
    .maybeSingle();
  try {
    const s = JSON.parse(String((data as { value?: string } | null)?.value ?? "{}")) as BackupState;
    return {
      cursors: s.cursors ?? {},
      sweep: s.sweep ?? { i: 0, offset: 0 },
      next: s.next,
      at: s.at,
      sweptAt: s.sweptAt,
    };
  } catch {
    return { cursors: {}, sweep: { i: 0, offset: 0 } };
  }
}

async function saveState(admin: Admin, s: BackupState) {
  await admin
    .from("site_content")
    .upsert({ key: STATE_KEY, value: JSON.stringify(s), updated_at: new Date().toISOString() }, { onConflict: "key" });
}

/** Sends rows to the hub's backup copy. Throws when the hub says no. */
async function upsertToHub(table: string, rows: unknown[]): Promise<void> {
  const { hubRpc } = await import("./ai-keys.server");
  const r = await hubRpc("og_bot_backup_upsert", { p_table: table, p_rows: rows }, 15_000);
  if (!r || r.status >= 300) throw new Error(`hub ${r?.status ?? "unreachable"}`);
}

/**
 * One run of the live copy. Returns a short line for the watcher's log ("off" without the hub key).
 * Never throws.
 */
export async function backupToHub(admin: Admin, deadline = Date.now() + 30_000): Promise<string> {
  try {
    const { hubKeySet } = await import("./ai-keys.server");
    if (!hubKeySet()) return "off";
    const state = await loadState(admin);
    const stopAt = deadline - MARGIN_MS;
    let pages = 0;
    let copied = 0;
    const failed: string[] = [];
    // Changes since last time, table by table (starting where the last run stopped).
    // Starts where the last run stopped, so every table gets its turn.
    const start = Math.abs(Number(state.next) || 0) % BACKUP_TABLES.length;
    let k = 0;
    for (; k < BACKUP_TABLES.length; k++) {
      if (Date.now() > stopAt || pages >= MAX_PAGES) break;
      const t: BackupTable = BACKUP_TABLES[(start + k) % BACKUP_TABLES.length];
      for (const col of t.cursors) {
        if (Date.now() > stopAt || pages >= MAX_PAGES) break;
        const ck = `${t.name}.${col}`;
        const from = state.cursors[ck] ?? "1970-01-01T00:00:00Z";
        const { data, error } = await admin
          .from(t.name)
          .select("*")
          .gt(col, from)
          .order(col, { ascending: true })
          .limit(PAGE);
        if (error) {
          failed.push(t.name);
          break;
        }
        const rows = (data ?? []) as Record<string, unknown>[];
        // Only pages with rows count towards the run's limit (an empty check is quick).
        if (!rows.length) continue;
        pages++;
        try {
          await upsertToHub(t.name, rows);
        } catch {
          failed.push(t.name);
          break;
        }
        copied += rows.length;
        const last = rows[rows.length - 1][col];
        if (typeof last === "string" && last) state.cursors[ck] = last;
        // Saved after every page: the watcher's deadline can cut the run short at any point.
        state.next = (start + k) % BACKUP_TABLES.length;
        await saveState(admin, state);
      }
    }
    state.next = (start + k) % BACKUP_TABLES.length;
    // The sweep: one page of one table, in turn, so even rows with no timestamp to follow are copied.
    // (Needs a few seconds: skipped when the run is nearly out of time.)
    // Once every SWEEP_EVERY_MS (was every run: 1,000 rows read and sent each minute, 2026-12-06). The changes
    // above are still copied every run; the nightly R2 copy holds everything too.
    const { sweepDue } = await import("./cron-turns");
    if (Date.now() < stopAt - 4_000 && sweepDue(state.sweptAt, Date.now())) {
      state.sweptAt = new Date().toISOString();
      const t = BACKUP_TABLES[Math.abs(Number(state.sweep.i) || 0) % BACKUP_TABLES.length];
      const offset = Math.max(0, Number(state.sweep.offset) || 0);
      let q = admin.from(t.name).select("*");
      for (const c of t.pk) q = q.order(c, { ascending: true });
      const { data, error } = await q.range(offset, offset + SWEEP_PAGE - 1);
      const rows = (data ?? []) as unknown[];
      let ok = !error;
      if (ok && rows.length) {
        try {
          await upsertToHub(t.name, rows);
          copied += rows.length;
        } catch {
          ok = false;
          failed.push(t.name);
        }
      }
      if (ok) state.sweep = nextSweep(state.sweep, rows.length, SWEEP_PAGE, BACKUP_TABLES.length);
    }
    state.at = new Date().toISOString();
    await saveState(admin, state);
    return `copied ${copied}${failed.length ? `, failed ${[...new Set(failed)].join(",")}` : ""}`;
  } catch (e) {
    console.warn("[backup] hub copy failed", e instanceof Error ? e.message : "error");
    return "failed";
  }
}
