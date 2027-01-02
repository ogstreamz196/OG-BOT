import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  type Db,
  pageSql,
  type Progress,
  runStep,
  type Store,
  TABLES_SQL,
} from "../../supabase/hub/functions/og-bot-backup-r2/steps";

const DAY = "2026-12-28";
const PROGRESS = `og-bot-live/${DAY}/_progress.json`;
const limits = { page: 10, maxChars: 400, maxMs: 1e9 };

/** Made-up tables keyed by `id`, answering the three questions the backup asks. */
function fakeDb(tables: Record<string, number>, broken?: string): Db {
  return async (text, params = []) => {
    if (text.includes("pg_class"))
      return Object.keys(tables)
        .sort()
        .map((name) => ({ name, keys: '[["id","integer"]]' }));
    const table = /og_bot\."(\w+)"/.exec(text)![1];
    if (table === broken) throw new Error("broken table");
    if (text.includes("count(*)")) return [{ n: String(tables[table]) }];
    const after = params.length ? Number(params[0]) : 0;
    const limit = Number(/limit (\d+)/.exec(text)![1]);
    const n = Math.max(0, Math.min(limit, tables[table] - after));
    return Array.from({ length: n }, (_, i) => ({
      line: `{"id": ${after + i + 1}}`,
      k0: String(after + i + 1),
    }));
  };
}
function fakeStore() {
  const files = new Map<string, Uint8Array | string>();
  const store: Store = {
    get: async (k) => (files.has(k) ? String(files.get(k)) : null),
    put: async (k, b) => void files.set(k, b),
  };
  const ids = (names: string[]) =>
    names
      .map((f) => gunzipSync(files.get(`og-bot-live/${DAY}/${f}`) as Uint8Array).toString())
      .join("")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l).id as number);
  return { files, store, ids };
}
const oneTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

async function untilDone(db: Db, store: Store, max = 100) {
  for (let runs = 1; runs <= max; runs++) {
    const r = await runStep(db, store, DAY, limits);
    if (r.progress.finished_at) return { ...r, runs };
  }
  throw new Error("never finished");
}

describe("nightly R2 backup in small steps", () => {
  it("copies every row once, splitting a big table over several runs", async () => {
    const { store, files, ids } = fakeStore();
    const r = await untilDone(fakeDb({ big: 205, empty: 0, exact: 10, small: 3 }), store);
    expect(r.runs).toBeGreaterThan(3);
    expect(r.status).toBeNull();
    const by = Object.fromEntries(r.progress.done.map((d) => [d.table, d]));
    expect(by.big.files.length).toBeGreaterThan(3);
    expect(ids(by.big.files)).toEqual(oneTo(205));
    expect(by.small.files).toEqual(["small.ndjson.gz"]);
    expect(ids(by.exact.files)).toEqual(oneTo(10));
    expect(by.empty).toMatchObject({ rows: 0, files: ["empty.ndjson.gz"] });
    expect(files.has(`og-bot-live/${DAY}/manifest.json`)).toBe(true);
  });

  it("carries on after a run that is killed before it saves its place", async () => {
    const { store, ids } = fakeStore();
    const db = fakeDb({ big: 205 });
    await runStep(db, store, DAY, limits);
    const dying: Store = {
      ...store,
      put: async (k, b, t) => {
        if (k === PROGRESS) throw new Error("killed");
        await store.put(k, b, t);
      },
    };
    await expect(runStep(db, dying, DAY, limits)).rejects.toThrow("killed");
    const r = await untilDone(db, store);
    expect(ids(r.progress.done[0].files)).toEqual(oneTo(205));
  });

  it("says it is unfinished until the last table is in, then does nothing more", async () => {
    const { store } = fakeStore();
    const db = fakeDb({ big: 205, small: 3 });
    expect((await runStep(db, store, DAY, limits)).status).toMatch(/^unfinished: 0 of 2 tables/);
    await untilDone(db, store);
    const again = await runStep(
      async () => Promise.reject(new Error("should not read")),
      store,
      DAY,
      limits,
    );
    expect(again).toMatchObject({ worked: false, status: null });
  });

  it("names a table that keeps failing and still copies the rest", async () => {
    const { store } = fakeStore();
    const r = await untilDone(fakeDb({ bad: 5, good: 5 }, "bad"), store);
    expect(r.status).toBe("finished with problems: bad broken table");
    expect(r.progress.done.find((d) => d.table === "good")?.rows).toBe(5);
  });

  it("reports a table whose copy is short", async () => {
    const { store } = fakeStore();
    const real = fakeDb({ a: 5 });
    const db: Db = async (q, p) => (q.includes("count(*)") ? [{ n: "9" }] : real(q, p));
    expect((await untilDone(db, store)).status).toBe("finished with problems: a 5 of 9 rows");
  });

  it("is content when people add or remove rows while a table is copied, and not when rows are missing", async () => {
    const real = fakeDb({ a: 5 });
    const counts =
      (...n: number[]): Db =>
      async (q, p) =>
        q.includes("count(*)") ? [{ n: String(n.shift()) }] : real(q, p);
    const grew = await untilDone(counts(5, 7), fakeStore().store);
    expect(grew.status).toBeNull();
    expect(grew.progress.done[0]).toMatchObject({ rows: 5, expected: 5 });
    expect((await untilDone(counts(6, 4), fakeStore().store)).status).toBeNull();
    expect((await untilDone(counts(8, 9), fakeStore().store)).status).toBe(
      "finished with problems: a 5 of 8 rows",
    );
  });

  it("reads the live database, never the old copy", () => {
    const sql = pageSql("songs", [["id", "uuid"]], false, 10);
    expect(sql).toContain('from og_bot."songs" as _row');
    expect(TABLES_SQL).toContain("'og_bot'::regnamespace");
    expect(sql + TABLES_SQL).not.toContain("og_bot_backup");
  });

  it("reads whole rows in the order of the full primary key", () => {
    const sql = pageSql(
      "signal_learn_samples",
      [
        ["market", "text"],
        ["t", "bigint"],
      ],
      true,
      2000,
    );
    expect(sql).toContain("to_jsonb(_row.*)::text as line");
    expect(sql).toContain('(_row."market", _row."t") > (($1::text)::text, ($2::text)::bigint)');
    expect(sql).toContain('order by _row."market", _row."t" limit 2000');
  });

  it("starts from a saved place of its own shape", async () => {
    const { store, files } = fakeStore();
    await runStep(fakeDb({ big: 205 }), store, DAY, limits);
    const p = JSON.parse(String(files.get(PROGRESS))) as Progress;
    expect(p.current).toMatchObject({ table: "big", files: ["big.0001.ndjson.gz"] });
  });
});
