// The work of the nightly backup, one small step at a time, kept apart from index.ts so it can be tested.
//
// Why steps: an edge worker may use only 2 seconds of CPU. Copying every table in one run passed that on
// 2026-12-11, once signal_shadows had grown, and each night after was killed part-way without a word. Now each
// run copies a few megabytes, writes down where it got to (_progress.json, next to the files), and the next
// minute's run carries on from there. A run that is killed only loses its own step.
//
// Since 2026-12-31 it copies the live database (schema og_bot, which ogbot.co.uk moved to that morning), into
// og-bot-live/. The older og-bot/ days hold the Lovable database, by way of og_bot_backup, which nothing fills now.

export type Db = (text: string, params?: string[]) => Promise<Record<string, unknown>[]>;
export type Store = {
  get(key: string): Promise<string | null>;
  put(key: string, body: Uint8Array | string, type: string): Promise<void>;
};
export type TableDone = {
  table: string;
  rows: number;
  /** Rows in the table. People use it while it is copied, so any count between its start and its end is whole. */
  expected: number;
  bytes: number;
  files: string[];
  error?: string;
};
export type Progress = {
  day: string;
  started_at: string;
  finished_at: string | null;
  done: TableDone[];
  /** The table being copied when the last step ended, if it was not finished. */
  current: {
    table: string;
    after: string[];
    rows: number;
    bytes: number;
    files: string[];
    /** Rows in the table when its copy began. */
    before: number;
  } | null;
  /** How many times in a row a step has failed on one table. */
  failing: { table: string; times: number; error: string } | null;
};
export type StepLimits = { page: number; maxChars: number; maxMs: number };

/** About a quarter of the CPU a worker is allowed, so a reused worker survives too. */
export const LIMITS: StepLimits = { page: 2000, maxChars: 8_000_000, maxMs: 40_000 };
/** A table that keeps failing is left out and named, so it can't hold back every table after it. */
const GIVE_UP_AFTER = 3;
const SCHEMA = "og_bot";
export const FOLDER = "og-bot-live";

const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

export const TABLES_SQL = `select c.relname::text as name,
    coalesce((select json_agg(json_build_array(a.attname, format_type(a.atttypid, a.atttypmod)) order by k.n)
      from pg_index i cross join lateral unnest(i.indkey::int2[]) with ordinality k(att, n)
      join pg_attribute a on a.attrelid = c.oid and a.attnum = k.att
      where i.indrelid = c.oid and i.indisprimary), '[]'::json)::text as keys
  from pg_class c
  where c.relnamespace = '${SCHEMA}'::regnamespace and c.relkind = 'r' and left(c.relname, 1) <> '_'
  order by c.relname collate "C"`;

/**
 * One page of a table, in primary key order, after the last key read. The whole row is written `_row.*`: the
 * older `to_jsonb(t)` saved only the column of that name from signal_learn_samples, which has a column `t`.
 */
export function pageSql(
  table: string,
  keys: [string, string][],
  after: boolean,
  limit: number,
): string {
  const cols = keys.map(([k]) => `_row.${ident(k)}`);
  const from = `from ${SCHEMA}.${ident(table)} as _row`;
  // Every table has a primary key. One without is read whole: it has no order to page by.
  if (!cols.length) return `select to_jsonb(_row.*)::text as line ${from}`;
  const where = after
    ? ` where (${cols.join(", ")}) > (${keys.map(([, type], i) => `($${i + 1}::text)::${type}`).join(", ")})`
    : "";
  return (
    `select to_jsonb(_row.*)::text as line, ${cols.map((c, i) => `${c}::text as k${i}`).join(", ")} ` +
    `${from}${where} order by ${cols.join(", ")} limit ${limit}`
  );
}

async function gzip(lines: string[]): Promise<Uint8Array> {
  const stream = new Blob([lines.length ? lines.join("\n") + "\n" : ""]).stream();
  return new Uint8Array(
    await new Response(stream.pipeThrough(new CompressionStream("gzip"))).arrayBuffer(),
  );
}

/** What `_status` says: null only once every table is copied in full. */
export function statusOf(p: Progress, total: number): string | null {
  if (!p.finished_at) {
    const stuck = p.failing ? `; ${p.failing.table}: ${p.failing.error}` : "";
    return `unfinished: ${p.done.length} of ${total} tables, started ${p.started_at}${stuck}`.slice(
      0,
      300,
    );
  }
  const bad = p.done.filter((d) => d.error || d.rows !== d.expected);
  if (!bad.length) return null;
  return `finished with problems: ${bad
    .map((d) => `${d.table} ${d.error ?? `${d.rows} of ${d.expected} rows`}`)
    .join("; ")}`.slice(0, 300);
}

/** Copies the next few megabytes of the day's backup and saves the place. Safe to run again after a crash. */
export async function runStep(
  db: Db,
  store: Store,
  day: string,
  limits: StepLimits = LIMITS,
  now: () => number = Date.now,
): Promise<{ progress: Progress; status: string | null; worked: boolean }> {
  const base = `${FOLDER}/${day}`;
  const saved = await store.get(`${base}/_progress.json`);
  const p: Progress = saved
    ? JSON.parse(saved)
    : {
        day,
        started_at: new Date(now()).toISOString(),
        finished_at: null,
        done: [],
        current: null,
        failing: null,
      };
  if (p.finished_at) return { progress: p, status: statusOf(p, p.done.length), worked: false };

  const tables = await db(TABLES_SQL);
  const began = now();
  let chars = 0;
  const spent = () => chars >= limits.maxChars || now() - began >= limits.maxMs;
  const count = async (table: string) =>
    Number((await db(`select count(*)::text as n from ${SCHEMA}.${ident(table)}`))[0].n);
  const save = () => store.put(`${base}/_progress.json`, JSON.stringify(p), "application/json");

  for (const t of tables) {
    const table = String(t.name);
    if (p.done.some((d) => d.table === table)) continue;
    if (spent()) break;
    const at =
      p.current?.table === table
        ? p.current
        : { table, after: [], rows: 0, bytes: 0, files: [], before: -1 };
    try {
      const keys = JSON.parse(String(t.keys)) as [string, string][];
      if (at.before < 0) at.before = await count(table);
      const lines: string[] = [];
      let after = at.after;
      let whole = false;
      do {
        const rows = await db(pageSql(table, keys, after.length > 0, limits.page), after);
        for (const r of rows) {
          const line = String(r.line);
          lines.push(line);
          chars += line.length;
        }
        const last = rows.at(-1);
        if (last) after = keys.map((_, i) => String(last[`k${i}`]));
        whole = !keys.length || rows.length < limits.page;
      } while (!whole && !spent());

      // One file for a table that fits in a step, numbered parts for one that doesn't.
      const single = whole && !at.files.length;
      if (lines.length || single) {
        const part = String(at.files.length + 1).padStart(4, "0");
        const file = single ? `${table}.ndjson.gz` : `${table}.${part}.ndjson.gz`;
        const gz = await gzip(lines);
        await store.put(`${base}/${file}`, gz, "application/gzip");
        at.files.push(file);
        at.bytes += gz.length;
        at.rows += lines.length;
      }
      at.after = after;
      p.failing = null;
      if (!whole) {
        p.current = at;
        break;
      }
      const end = await count(table);
      const [low, high] = [Math.min(at.before, end), Math.max(at.before, end)];
      p.done.push({
        table,
        rows: at.rows,
        expected: Math.min(Math.max(at.rows, low), high),
        bytes: at.bytes,
        files: at.files,
      });
      p.current = null;
    } catch (e) {
      const error = (e instanceof Error ? e.message : "error").slice(0, 160);
      const times = p.failing?.table === table ? p.failing.times + 1 : 1;
      p.failing = { table, times, error };
      if (times >= GIVE_UP_AFTER) {
        p.done.push({
          table,
          rows: at.rows,
          expected: -1,
          bytes: at.bytes,
          files: at.files,
          error,
        });
        p.current = null;
        p.failing = null;
      }
      break;
    }
  }

  if (tables.length > 0 && tables.every((t) => p.done.some((d) => d.table === t.name))) {
    p.finished_at = new Date(now()).toISOString();
    const manifest = { day, started_at: p.started_at, finished_at: p.finished_at, tables: p.done };
    await store.put(`${base}/manifest.json`, JSON.stringify(manifest, null, 2), "application/json");
  }
  await save();
  return { progress: p, status: statusOf(p, tables.length), worked: true };
}
