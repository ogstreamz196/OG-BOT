// The engine's busy state stays on the PC (the Boss, 2026-12-10: "Create workers on local pc from now if anything
// uses database query credits… Same for cloud credits"). Every minute the engine rewrote a dozen site_content
// rows in the cloud (the micro/rapid labs ~32 KB, the scan log ~23 KB, the spread table ~11 KB, the autopsy and
// every strategy's lastTry timestamp), and each write also fed the cloud's realtime log. On the PC those keys
// are kept in memory and written to the cloud only every FLUSH_MS, latest value only; everything else goes
// straight through. Only the engine uses this (tools/signal-engine/engine.ts); the website is unchanged.
//
// It handles the two shapes those keys are used with: `.select(cols).eq("key", k).maybeSingle()` (or .single())
// and `.upsert({ key, value, updated_at }, opts)`. Any other query, or a key that isn't held, goes to the cloud
// exactly as asked. A held key not seen yet is read from the cloud once and then served from the PC.

/** The keys kept on the PC. The learning settings, filters and records are NOT held: the website reads them. */
export const HELD_KEYS: RegExp[] = [
  /^signals\.[A-Za-z]+\.lastTry(\.[A-Z0-9]+)?$/,
  /^signals\.[A-Za-z.]+\.(lastRun|lastAt)$/,
  /^signals\.(microlab\.v2|rapidlab|spreads\.now|autopsy\.v2|scanlog|deskRuns)$/,
];
export const isHeld = (key: unknown): key is string =>
  typeof key === "string" && HELD_KEYS.some((r) => r.test(key));

/** How often held keys are written to the cloud (so the cloud backup and the Boss's pages stay recent). */
export const FLUSH_MS = 5 * 60_000;

type Row = { key: string; value: string; updated_at: string };
type Result = { data: unknown; error: unknown };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Builder = any;

export type HeldStore = {
  rows: Map<string, Row>;
  dirty: Set<string>;
};
export const newHeldStore = (): HeldStore => ({ rows: new Map(), dirty: new Set() });

const done = (r: Result) => {
  const p = Promise.resolve(r) as Promise<Result> & Record<string, unknown>;
  // `.select()` / `.maybeSingle()` after an upsert give the same answer.
  for (const m of ["select", "maybeSingle", "single", "throwOnError"]) p[m] = () => done(r);
  return p;
};

function pick(row: Row, cols: string): Record<string, unknown> {
  if (!cols || cols === "*") return { ...row };
  const out: Record<string, unknown> = {};
  for (const c of cols.split(",").map((s) => s.trim()))
    if (c in row) out[c] = row[c as keyof Row];
  return out;
}

/**
 * The site_content table as the engine sees it: held keys from the PC, the rest from the cloud.
 * `cloud()` makes a fresh cloud query builder for site_content.
 */
export function heldTable(store: HeldStore, cloud: () => Builder): Builder {
  return new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === "upsert")
          return (values: unknown, opts?: unknown) => {
            const list = (Array.isArray(values) ? values : [values]) as Record<string, unknown>[];
            const held = list.filter((r) => isHeld(r?.key));
            const rest = list.filter((r) => !isHeld(r?.key));
            for (const r of held) {
              const key = r.key as string;
              store.rows.set(key, {
                key,
                value: typeof r.value === "string" ? r.value : JSON.stringify(r.value),
                updated_at: String(r.updated_at ?? new Date().toISOString()),
              });
              store.dirty.add(key);
            }
            if (!rest.length) return done({ data: null, error: null });
            return cloud().upsert(Array.isArray(values) ? rest : rest[0], opts);
          };
        if (prop === "select") return (cols = "*", opts?: unknown) => selectQuery(store, cloud, cols, opts);
        // Anything else (update, insert, delete...) goes to the cloud unchanged.
        const b = cloud();
        const v = b[prop];
        return typeof v === "function" ? v.bind(b) : v;
      },
    },
  );
}

function selectQuery(store: HeldStore, cloud: () => Builder, cols: string, opts?: unknown): Builder {
  const calls: [string, unknown[]][] = [];
  const run = async (): Promise<Result> => {
    const eqKey = calls.find(([m, a]) => m === "eq" && a[0] === "key")?.[1][1];
    const onlyKey = calls.every(([m, a]) => (m === "eq" && a[0] === "key") || m === "maybeSingle" || m === "single" || m === "limit");
    const one = calls.some(([m]) => m === "maybeSingle" || m === "single");
    if (onlyKey && isHeld(eqKey)) {
      let row = store.rows.get(eqKey);
      if (!row) {
        // First time: the cloud's copy, then the PC keeps it.
        const r = (await cloud().select("key, value, updated_at").eq("key", eqKey).maybeSingle()) as Result;
        if (r.error) return r;
        const got = r.data as Row | null;
        if (got) {
          row = { key: got.key, value: got.value, updated_at: got.updated_at };
          store.rows.set(eqKey, row);
        }
      }
      if (!row) return { data: one ? null : [], error: null };
      return { data: one ? pick(row, cols) : [pick(row, cols)], error: null };
    }
    let b = cloud().select(cols, opts);
    for (const [m, a] of calls) b = b[m](...a);
    const r = (await b) as Result;
    // A list that includes held keys: the PC's newer values replace the cloud's.
    if (!r.error && Array.isArray(r.data))
      r.data = (r.data as Record<string, unknown>[]).map((d) => {
        const mine = isHeld(d.key) ? store.rows.get(d.key) : undefined;
        return mine ? { ...d, ...pick(mine, cols) } : d;
      });
    return r;
  };
  const q: Builder = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === "then") return (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) => run().then(ok, bad);
        if (prop === "catch") return (bad: (e: unknown) => unknown) => run().catch(bad);
        return (...args: unknown[]) => {
          calls.push([prop, args]);
          return q;
        };
      },
    },
  );
  return q;
}

/** Writes the held keys that changed to the cloud in one call. Returns how many. Never throws. */
export async function flushHeld(store: HeldStore, cloud: () => Builder): Promise<number> {
  if (!store.dirty.size) return 0;
  const keys = [...store.dirty];
  const rows = keys.map((k) => store.rows.get(k)).filter(Boolean) as Row[];
  try {
    const r = (await cloud().upsert(rows, { onConflict: "key" })) as Result;
    if (r?.error) return 0;
    // Changed again while it was being sent: stays dirty for the next flush.
    for (const row of rows) if (store.rows.get(row.key)?.updated_at === row.updated_at) store.dirty.delete(row.key);
    return rows.length;
  } catch {
    return 0;
  }
}
