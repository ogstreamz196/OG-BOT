// The settings table (site_content, about 160 rows) kept in the PC engine's memory (the Boss, 2026-12-27: "move the
// signal engine fully to my intel it doesnt need to query database, just the odd daily synch"). The engine re-read
// the same few settings about 80,000 times a day. Now it reads them from the PC, and one small check (every key's
// time) picks up what the website or Telegram changed. Only the engine uses this (tools/signal-engine/engine.ts).
//
// - Reads by key (eq, in, like) come from the PC. Anything else goes to the cloud exactly as asked. So does every read
//   from the moment a check fails, or takes longer than CHECK_MS, until one works again: an old "on" is never served
//   when the PC couldn't see whether a switch was turned off.
// - Writes always go to the cloud. If the website changed the same setting since the PC last looked, only the fields
//   the engine changed are written over it, so a switch the Boss just tapped is never undone.
// Kept in memory only: some settings hold keys, which never go on the PC's disk.

/** Older than this since the last good check: ask the cloud instead. */
export const MAX_AGE_MS = 90_000;
/** A check that hasn't answered by now counts as failed until it does. */
export const CHECK_MS = 10_000;
/** The API gives at most this many rows at once: more settings than this and the PC stops keeping them. */
const MAX_ROWS = 1000;

type Row = { key: string; value: string; updated_at: string } & Record<string, unknown>;
type Result = { data: unknown; error: unknown };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Builder = any;
type Call = [string, unknown[]];

const at = (r: { updated_at?: unknown } | undefined) => Date.parse(String(r?.updated_at ?? "")) || 0;
const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

/** SQL LIKE as a pattern: % is anything, _ is one character. Pure. */
export function likeRe(pattern: string): RegExp {
  const body = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, "[\\s\\S]*")
    .replace(/_/g, "[\\s\\S]");
  return new RegExp(`^${body}$`);
}

/** What to write when both sides changed a setting: theirs, with only the fields we changed. Pure. */
export function mergeSetting(base: string, mine: string, theirs: string): string {
  const obj = (s: string) => {
    try {
      const v = JSON.parse(s);
      return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  };
  const [b, m, t] = [obj(base), obj(mine), obj(theirs)];
  if (!b || !m || !t) return mine;
  const out = { ...t };
  for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) {
    if (JSON.stringify(b[k]) === JSON.stringify(m[k])) continue;
    if (k in m) out[k] = m[k];
    else delete out[k];
  }
  return JSON.stringify(out);
}

/** Only the engine writes these, so there's nobody's change to look for first. */
const ENGINE_ONLY = /^signals\.engine(\.shadows)?$/;

export function newMirror(cloud: () => Builder, clock: () => number = Date.now) {
  const rows = new Map<string, Row>();
  const wrote = new Map<string, number>();
  let checkedAt = -Infinity;
  let tick = 0;
  let running: Promise<boolean> | null = null;
  const stats = { served: 0, cloud: 0, checks: 0 };

  const fresh = () => clock() - checkedAt < MAX_AGE_MS;

  async function check(): Promise<boolean> {
    const slow = setTimeout(() => (checkedAt = -Infinity), CHECK_MS);
    const ok = await look();
    clearTimeout(slow);
    if (!ok) checkedAt = -Infinity;
    return ok;
  }

  async function look(): Promise<boolean> {
    const startTick = ++tick;
    // Written by the engine after this check began: the PC's own copy is the newer one.
    const mineNewer = (k: string) => (wrote.get(k) ?? 0) > startTick;
    try {
      stats.checks++;
      const list = (await cloud().select("key, updated_at").limit(MAX_ROWS)) as Result;
      const all = list.data as Row[] | null;
      if (list.error || !Array.isArray(all) || all.length >= MAX_ROWS) return false;
      const changed = all
        .filter((r) => !rows.has(r.key) || at(rows.get(r.key)) !== at(r))
        .map((r) => r.key);
      if (changed.length) {
        const q = cloud().select("*");
        const got = (await (changed.length > 40 ? q.limit(MAX_ROWS) : q.in("key", changed))) as Result;
        if (got.error || !Array.isArray(got.data)) return false;
        for (const r of got.data as Row[]) if (!mineNewer(r.key)) rows.set(r.key, r);
      }
      const there = new Set(all.map((r) => r.key));
      for (const k of [...rows.keys()]) if (!there.has(k) && !mineNewer(k)) rows.delete(k);
      checkedAt = clock();
      return true;
    } catch {
      return false;
    }
  }

  /** Picks up what changed in the cloud. Checks asked for at the same time run one after another. Never throws. */
  function refresh(): Promise<boolean> {
    const next = (running ?? Promise.resolve(true)).then(check);
    running = next;
    return next;
  }

  const project = (r: Row, cols: string) => {
    if (!cols || cols.trim() === "*") return { ...r };
    return Object.fromEntries(
      cols
        .split(",")
        .map((c) => c.trim())
        .map((c) => [c, r[c] ?? null]),
    );
  };

  /** The answer from the PC, or null when the question isn't one it can answer. */
  function answer(cols: string, opts: unknown, calls: Call[]): Result | null {
    if (opts || !fresh() || /[():]/.test(cols)) return null;
    let found = [...rows.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
    let filtered = false;
    let one = "";
    let limit = Infinity;
    for (const [m, a] of calls) {
      if (m === "eq" && a[0] === "key") found = found.filter((r) => r.key === a[1]);
      else if (m === "in" && a[0] === "key" && Array.isArray(a[1])) {
        const want = new Set(a[1] as string[]);
        found = found.filter((r) => want.has(r.key));
      } else if (m === "like" && a[0] === "key") {
        const re = likeRe(String(a[1]));
        found = found.filter((r) => re.test(r.key));
      } else if (m === "limit" && a.length === 1) {
        limit = Number(a[0]);
        continue;
      } else if (m === "maybeSingle" || m === "single") {
        one = m;
        continue;
      } else return null;
      filtered = true;
    }
    if (!filtered) return null;
    const out = found.slice(0, limit).map((r) => project(r, cols));
    if (!one) return { data: out, error: null };
    if (out.length > 1 || (one === "single" && !out.length)) return null; // the cloud words the error
    return { data: out[0] ?? null, error: null };
  }

  async function save(b: () => Builder, values: unknown, opts: unknown, calls: Call[]): Promise<Result> {
    const many = Array.isArray(values);
    const list = (many ? values : [values]) as Row[];
    const ignore = !!(opts as { ignoreDuplicates?: boolean } | undefined)?.ignoreDuplicates;
    const send = ignore ? list : await Promise.all(list.map((r) => merged(b, r)));
    let q = b().upsert(many ? send : send[0], opts);
    for (const [m, a] of calls) q = q[m](...a);
    const r = (await q) as Result;
    if (r?.error) return r;
    if (ignore) await refresh();
    else
      for (const row of send) {
        wrote.set(row.key, ++tick);
        const old = rows.get(row.key);
        rows.set(row.key, { ...old, ...row, value: text(row.value), updated_at: row.updated_at ?? old?.updated_at ?? "" });
      }
    return r;
  }

  async function merged(b: () => Builder, r: Row): Promise<Row> {
    const base = rows.get(r.key);
    if (!base || ENGINE_ONLY.test(r.key)) return r;
    const now = (await b().select("value, updated_at").eq("key", r.key).maybeSingle()) as Result;
    const theirs = now.data as Row | null;
    if (now.error || !theirs || at(theirs) === at(base)) return r;
    return { ...r, value: mergeSetting(base.value, text(r.value), text(theirs.value)) };
  }

  /** site_content as the engine sees it; `b` makes a fresh cloud query. */
  function table(b: () => Builder): Builder {
    const chain = (run: (calls: Call[]) => Promise<Result>): Builder => {
      const calls: Call[] = [];
      const p: Builder = new Proxy(
        {},
        {
          get(_t, prop: string) {
            if (prop === "then")
              return (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) => run(calls).then(ok, bad);
            if (prop === "catch") return (bad: (e: unknown) => unknown) => run(calls).catch(bad);
            if (prop === "finally") return (f: () => void) => run(calls).finally(f);
            return (...a: unknown[]) => {
              calls.push([prop, a]);
              return p;
            };
          },
        },
      );
      return p;
    };
    return {
      select: (cols = "*", opts?: unknown) =>
        chain(async (calls) => {
          const mine = answer(cols, opts, calls);
          if (mine) {
            stats.served++;
            return mine;
          }
          stats.cloud++;
          let q = b().select(cols, opts);
          for (const [m, a] of calls) q = q[m](...a);
          return (await q) as Result;
        }),
      upsert: (values: unknown, opts?: unknown) => chain((calls) => save(b, values, opts, calls)),
      // Claims and removals happen in the cloud as asked; then the PC looks at what changed.
      ...Object.fromEntries(
        ["insert", "update", "delete"].map((op) => [
          op,
          (...args: unknown[]) =>
            chain(async (calls) => {
              let q = b()[op](...args);
              for (const [m, a] of calls) q = q[m](...a);
              const r = (await q) as Result;
              await refresh();
              return r;
            }),
        ]),
      ),
    };
  }

  return { table, refresh, stats: () => ({ ...stats, rows: rows.size }) };
}
