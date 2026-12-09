// A small stand-in for the database client's table queries, kept in a database file on the Boss's PC
// (OG SIGNAL ENGINE stage 2). The signal code calls `admin.from("signal_shadows")...` exactly as it does on
// the website; on the PC those calls land here instead of the cloud. It covers the query shapes the signal
// code and the desktop app use (filters, or/ilike, order, range, count, insert, upsert, update), and it
// never deletes anything (the Boss's rule): a delete comes back as an error.
//
// The database itself is handed in (node:sqlite's DatabaseSync on the PC), so this file has no Node imports.

export type SqlDb = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...p: unknown[]): unknown[];
    get(...p: unknown[]): unknown;
    run(...p: unknown[]): { changes: number | bigint };
  };
};

export type ColType = "text" | "real" | "ts";
export type TableSpec = { name: string; key: string; cols: Record<string, ColType> };

/** The shadow trades (signal-shadows.server.ts): the setups the bot followed but didn't send. */
export const SHADOWS_SPEC: TableSpec = {
  name: "signal_shadows",
  key: "key",
  cols: {
    key: "text",
    market: "text",
    label: "text",
    timeframe: "text",
    direction: "text",
    entry: "real",
    entry_type: "text",
    stop: "real",
    tp: "real",
    confidence_pct: "real",
    reason: "text",
    decimals: "real",
    pip: "real",
    offset: "real",
    status: "text",
    outcome: "text",
    pips: "real",
    entered_at: "ts",
    last_candle_at: "ts",
    closed_at: "ts",
    created_at: "ts",
    expires_at: "ts",
  },
};

const q = (c: string) => `"${c.replace(/"/g, "")}"`;

/** Creates the table and its indexes if they aren't there. */
export function ensureTable(db: SqlDb, spec: TableSpec) {
  const cols = Object.entries(spec.cols).map(
    ([c, t]) => `${q(c)} ${t === "real" ? "REAL" : "TEXT"}${c === spec.key ? " PRIMARY KEY" : ""}`,
  );
  db.exec(`CREATE TABLE IF NOT EXISTS ${q(spec.name)} (${cols.join(", ")})`);
  for (const c of ["created_at", "status", "market", "outcome"])
    if (spec.cols[c])
      db.exec(`CREATE INDEX IF NOT EXISTS ${q(`${spec.name}_${c}`)} ON ${q(spec.name)} (${q(c)})`);
}

/** A stored value: times as one ISO form (so they sort as text), numbers as numbers. Pure. */
export function cell(type: ColType | undefined, v: unknown): string | number | null {
  if (v === null || v === undefined || v === "") return null;
  if (type === "real") {
    const n = Number(v);
    if (Number.isFinite(n) && typeof v !== "object") return n;
    // Not a number after all (a copied column that changed): keep what it says rather than lose it.
    return typeof v === "object" ? JSON.stringify(v) : String(v);
  }
  if (type === "ts") {
    const t = Date.parse(String(v));
    return Number.isFinite(t) ? new Date(t).toISOString() : String(v);
  }
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

type Res = { data: unknown; error: { message: string } | null; count: number | null };
const fail = (message: string): Res => ({ data: null, error: { message }, count: null });

class LocalQuery implements PromiseLike<Res> {
  private where: string[] = [];
  private params: unknown[] = [];
  private cols = "*";
  private countMode = false;
  private head = false;
  private orders: string[] = [];
  private lim?: number;
  private off = 0;
  private op: "select" | "update" | "insert" | "delete" = "select";
  private rows: Record<string, unknown>[] = [];
  private patch: Record<string, unknown> = {};
  private upsertMode?: { ignore: boolean };
  private one?: "single" | "maybe";
  private err?: string;

  constructor(
    private db: SqlDb,
    private spec: TableSpec,
  ) {}

  private col(c: string): string | null {
    if (!(c in this.spec.cols)) {
      this.err ??= `column ${c} is not kept on the PC`;
      return null;
    }
    return q(c);
  }
  private val(c: string, v: unknown) {
    return cell(this.spec.cols[c], v);
  }
  private cmp(c: string, sign: string, v: unknown) {
    const k = this.col(c);
    if (k) {
      this.where.push(`${k} ${sign} ?`);
      this.params.push(this.val(c, v));
    }
    return this;
  }
  private list(v: unknown): unknown[] {
    if (Array.isArray(v)) return v;
    const s = String(v ?? "").trim();
    return s
      .replace(/^\(|\)$/g, "")
      .split(",")
      .map((x) => x.trim().replace(/^"|"$/g, ""))
      .filter(Boolean);
  }

  select(cols = "*", opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") {
      this.cols = cols;
      this.countMode = !!opts?.count;
      this.head = !!opts?.head;
    }
    return this;
  }
  eq(c: string, v: unknown) {
    return this.cmp(c, "=", v);
  }
  neq(c: string, v: unknown) {
    return this.cmp(c, "<>", v);
  }
  gt(c: string, v: unknown) {
    return this.cmp(c, ">", v);
  }
  gte(c: string, v: unknown) {
    return this.cmp(c, ">=", v);
  }
  lt(c: string, v: unknown) {
    return this.cmp(c, "<", v);
  }
  lte(c: string, v: unknown) {
    return this.cmp(c, "<=", v);
  }
  in(c: string, v: unknown) {
    const k = this.col(c);
    const xs = this.list(v);
    if (k) {
      if (!xs.length) this.where.push("0");
      else {
        this.where.push(`${k} IN (${xs.map(() => "?").join(",")})`);
        this.params.push(...xs.map((x) => this.val(c, x)));
      }
    }
    return this;
  }
  is(c: string, v: unknown) {
    const k = this.col(c);
    if (k) this.where.push(`${k} IS ${v === null ? "NULL" : v ? "1" : "0"}`);
    return this;
  }
  ilike(c: string, pattern: string) {
    const k = this.col(c);
    if (k) {
      this.where.push(`${k} LIKE ?`);
      this.params.push(pattern);
    }
    return this;
  }
  not(c: string, op: string, v: unknown) {
    const k = this.col(c);
    if (!k) return this;
    if (op === "is") this.where.push(`${k} IS NOT ${v === null ? "NULL" : v ? "1" : "0"}`);
    else if (op === "in") {
      const xs = this.list(v);
      if (xs.length) {
        this.where.push(`(${k} IS NULL OR ${k} NOT IN (${xs.map(() => "?").join(",")}))`);
        this.params.push(...xs.map((x) => this.val(c, x)));
      }
    } else if (op === "eq") {
      this.where.push(`${k} <> ?`);
      this.params.push(this.val(c, v));
    } else this.err ??= `not.${op} is not supported on the PC`;
    return this;
  }
  /** Only `col.ilike.%x%` and `col.eq.x` parts, joined by commas (what the desktop app sends). */
  or(expr: string) {
    const parts: string[] = [];
    for (const raw of expr.split(",")) {
      const m = /^([a-z_]+)\.(ilike|eq)\.(.*)$/.exec(raw.trim());
      if (!m) {
        this.err ??= `or(${raw}) is not supported on the PC`;
        return this;
      }
      const k = this.col(m[1] ?? "");
      if (!k) return this;
      parts.push(m[2] === "ilike" ? `${k} LIKE ?` : `${k} = ?`);
      this.params.push(m[2] === "ilike" ? m[3] : this.val(m[1] ?? "", m[3]));
    }
    if (parts.length) this.where.push(`(${parts.join(" OR ")})`);
    return this;
  }
  order(c: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    const k = this.col(c);
    const asc = opts?.ascending ?? true;
    const nullsFirst = opts?.nullsFirst ?? !asc;
    if (k)
      this.orders.push(
        `(${k} IS NULL) ${nullsFirst ? "DESC" : "ASC"}`,
        `${k} ${asc ? "ASC" : "DESC"}`,
      );
    return this;
  }
  limit(n: number) {
    this.lim = Math.max(0, Math.floor(n));
    return this;
  }
  range(a: number, b: number) {
    this.off = Math.max(0, Math.floor(a));
    this.lim = Math.max(0, Math.floor(b) - this.off + 1);
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }
  insert(rows: Record<string, unknown> | Record<string, unknown>[]) {
    this.op = "insert";
    this.rows = Array.isArray(rows) ? rows : [rows];
    return this;
  }
  upsert(
    rows: Record<string, unknown> | Record<string, unknown>[],
    opts?: { onConflict?: string; ignoreDuplicates?: boolean },
  ) {
    this.insert(rows);
    if (opts?.onConflict && opts.onConflict !== this.spec.key)
      this.err ??= `upsert on ${opts.onConflict} is not supported on the PC`;
    this.upsertMode = { ignore: !!opts?.ignoreDuplicates };
    return this;
  }
  update(patch: Record<string, unknown>) {
    this.op = "update";
    this.patch = patch;
    return this;
  }
  /** Never: stored learning data is never deleted (the Boss's rule). */
  delete() {
    this.op = "delete";
    return this;
  }

  private whereSql() {
    return this.where.length ? ` WHERE ${this.where.join(" AND ")}` : "";
  }

  run(): Res {
    if (this.err) return fail(this.err);
    const t = q(this.spec.name);
    try {
      if (this.op === "delete") return fail("deleting stored learning data is not allowed");
      if (this.op === "insert") {
        let n = 0;
        for (const r of this.rows) {
          const row: Record<string, unknown> = { created_at: new Date().toISOString(), ...r };
          const cols = Object.keys(row).filter((c) => c in this.spec.cols);
          const set = cols.filter((c) => c !== this.spec.key);
          const verb = this.upsertMode?.ignore ? "INSERT OR IGNORE" : "INSERT";
          const tail =
            this.upsertMode && !this.upsertMode.ignore && set.length
              ? ` ON CONFLICT(${q(this.spec.key)}) DO UPDATE SET ${set.map((c) => `${q(c)} = excluded.${q(c)}`).join(", ")}`
              : "";
          n += Number(
            this.db
              .prepare(
                `${verb} INTO ${t} (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})${tail}`,
              )
              .run(...cols.map((c) => this.val(c, row[c]))).changes,
          );
        }
        return { data: null, error: null, count: n };
      }
      if (this.op === "update") {
        const cols = Object.keys(this.patch).filter((c) => c in this.spec.cols);
        if (!cols.length) return { data: null, error: null, count: 0 };
        const n = this.db
          .prepare(`UPDATE ${t} SET ${cols.map((c) => `${q(c)} = ?`).join(", ")}${this.whereSql()}`)
          .run(...cols.map((c) => this.val(c, this.patch[c])), ...this.params).changes;
        return { data: null, error: null, count: Number(n) };
      }
      const pick = this.cols
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      const sel = pick.includes("*") ? "*" : pick.map((c) => this.col(c)).join(", ");
      if (this.err) return fail(this.err);
      const count = this.countMode
        ? Number(
            (
              this.db
                .prepare(`SELECT COUNT(*) AS n FROM ${t}${this.whereSql()}`)
                .get(...this.params) as {
                n: number;
              }
            ).n,
          )
        : null;
      if (this.head) return { data: null, error: null, count };
      const order = this.orders.length ? ` ORDER BY ${this.orders.join(", ")}` : "";
      const page =
        this.lim !== undefined
          ? ` LIMIT ${this.lim} OFFSET ${this.off}`
          : this.off
            ? ` LIMIT -1 OFFSET ${this.off}`
            : "";
      const rows = this.db
        .prepare(`SELECT ${sel} FROM ${t}${this.whereSql()}${order}${page}`)
        .all(...this.params) as Record<string, unknown>[];
      const data = rows.map((r) => ({ ...r }));
      if (this.one) {
        if (data.length > 1 || (this.one === "single" && !data.length))
          return fail(`expected one row, found ${data.length}`);
        return { data: data[0] ?? null, error: null, count };
      }
      return { data, error: null, count };
    } catch (e) {
      return fail(e instanceof Error ? e.message : "local database error");
    }
  }

  then<A = Res, B = never>(
    ok?: ((v: Res) => A | PromiseLike<A>) | null,
    bad?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, bad);
  }
}

/** `admin.from(name)` for a table kept on the PC. */
export function localFrom(db: SqlDb, spec: TableSpec) {
  return new LocalQuery(db, spec);
}

/**
 * Copies cloud rows into the PC's table (the cloud keeps its own; nothing is deleted). New keys go in; a
 * row the PC still has running takes the cloud's result when the cloud finished it (the PC was off).
 * Says how many rows changed. Pure apart from the database handed in.
 */
export function mergeRows(db: SqlDb, spec: TableSpec, rows: Record<string, unknown>[]): number {
  const cols = Object.keys(spec.cols);
  const t = q(spec.name);
  const ins = db.prepare(
    `INSERT OR IGNORE INTO ${t} (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
  );
  const set = cols.filter((c) => c !== spec.key);
  const fin = db.prepare(
    `UPDATE ${t} SET ${set.map((c) => `${q(c)} = ?`).join(", ")} WHERE ${q(spec.key)} = ? AND outcome IS NULL`,
  );
  let n = 0;
  db.exec("BEGIN");
  try {
    for (const r of rows) {
      const vals = cols.map((c) => cell(spec.cols[c], r[c]));
      const added = Number(ins.run(...vals).changes);
      n += added;
      if (!added && r.outcome != null && "outcome" in spec.cols)
        n += Number(fin.run(...set.map((c) => cell(spec.cols[c], r[c])), r[spec.key]).changes);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return n;
}

/** The website's summary of the PC's finished shadows: per period, one line per market/reason/outcome. */
export type ShadowGroup = {
  market: string;
  label: string;
  reason: string;
  outcome: string;
  pip: number | null;
  n: number;
  pips: number;
};
export type ShadowSummary = { at: string; total: number; periods: Record<string, ShadowGroup[]> };
export const SHADOW_SUMMARY_KEY = "signals.engine.shadows";
/** The website uses the PC's summary while it's at most this old (the PC catches up on the cloud's rows). */
export const SHADOW_SUMMARY_MAX_AGE_MS = 7 * 86_400_000;

/** Builds the summary from the PC's table. */
export function shadowSummary(
  db: SqlDb,
  days: readonly number[],
  retired: string[],
  now = Date.now(),
): ShadowSummary {
  const t = q(SHADOWS_SPEC.name);
  const total = Number((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n);
  const periods: Record<string, ShadowGroup[]> = {};
  const notRetired = retired.length
    ? ` AND market NOT IN (${retired.map(() => "?").join(",")})`
    : "";
  for (const d of days) {
    const since = new Date(now - d * 86_400_000).toISOString();
    periods[String(d)] = (
      db
        .prepare(
          `SELECT market, label, reason, outcome, pip, COUNT(*) AS n, COALESCE(SUM(pips), 0) AS pips FROM ${t}
           WHERE created_at >= ? AND outcome IS NOT NULL${notRetired}
           GROUP BY market, label, reason, outcome, pip`,
        )
        .all(since, ...retired) as ShadowGroup[]
    ).map((g) => ({ ...g, n: Number(g.n), pips: Math.round(Number(g.pips) * 10) / 10 }));
  }
  return { at: new Date(now).toISOString(), total, periods };
}

/** The PC's summary if it's recent enough to use. Pure. */
export function parseShadowSummary(v: unknown, now = Date.now()): ShadowSummary | null {
  let s: ShadowSummary | null;
  try {
    s = (typeof v === "string" ? JSON.parse(v) : v) as ShadowSummary | null;
  } catch {
    return null;
  }
  if (!s || typeof s !== "object" || typeof s.at !== "string" || !s.periods) return null;
  const at = Date.parse(s.at);
  if (!Number.isFinite(at) || now - at > SHADOW_SUMMARY_MAX_AGE_MS) return null;
  return s;
}

/* ── The PC's copy of the cloud's tables (Cloud-Copy\cloud.db) ─────────────────────────────────────────── */

/** A column's type from the values seen in it. Pure. */
export function inferType(values: unknown[]): ColType {
  const v = values.find((x) => x !== null && x !== undefined);
  if (typeof v === "number" || typeof v === "boolean") return "real";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v)) return "ts";
  return "text";
}

/**
 * Makes sure the PC has a table for these cloud rows, adding any new columns, and returns its shape.
 * The shape is kept in `_cols` so the copy knows each column's type between runs.
 */
export function ensureCopyTable(
  db: SqlDb,
  name: string,
  rows: Record<string, unknown>[],
  key: string | null,
): TableSpec {
  db.exec(
    "CREATE TABLE IF NOT EXISTS _cols (tbl TEXT, col TEXT, type TEXT, PRIMARY KEY (tbl, col))",
  );
  const known = new Map(
    (
      db.prepare("SELECT col, type FROM _cols WHERE tbl = ?").all(name) as {
        col: string;
        type: ColType;
      }[]
    ).map((r) => [r.col, r.type]),
  );
  const seen = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const fresh = !known.size;
  if (fresh) {
    const cols = seen.map(
      (c) =>
        `${q(c)} ${inferType(rows.map((r) => r[c])) === "real" ? "REAL" : "TEXT"}${c === key ? " PRIMARY KEY" : ""}`,
    );
    if (!cols.length) cols.push(`${q(key ?? "id")} TEXT`);
    db.exec(`CREATE TABLE IF NOT EXISTS ${q(name)} (${cols.join(", ")})`);
  }
  const add = db.prepare("INSERT OR IGNORE INTO _cols (tbl, col, type) VALUES (?, ?, ?)");
  for (const c of seen) {
    if (known.has(c)) continue;
    const t = inferType(rows.map((r) => r[c]));
    if (!fresh)
      db.exec(`ALTER TABLE ${q(name)} ADD COLUMN ${q(c)} ${t === "real" ? "REAL" : "TEXT"}`);
    add.run(name, c, t);
    known.set(c, t);
  }
  for (const c of ["created_at", "updated_at"])
    if (known.has(c))
      db.exec(`CREATE INDEX IF NOT EXISTS ${q(`${name}_${c}`)} ON ${q(name)} (${q(c)})`);
  return { name, key: key ?? "", cols: Object.fromEntries(known) };
}

/** Writes cloud rows into the PC's copy: replaced by key when the table has one, else added. */
export function upsertRows(db: SqlDb, spec: TableSpec, rows: Record<string, unknown>[]): number {
  if (!rows.length) return 0;
  const cols = Object.keys(spec.cols);
  const set = cols.filter((c) => c !== spec.key);
  const tail =
    spec.key && set.length
      ? ` ON CONFLICT(${q(spec.key)}) DO UPDATE SET ${set.map((c) => `${q(c)} = excluded.${q(c)}`).join(", ")}`
      : "";
  const ins = db.prepare(
    `INSERT INTO ${q(spec.name)} (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})${tail}`,
  );
  let n = 0;
  db.exec("BEGIN");
  try {
    for (const r of rows)
      n += Number(ins.run(...cols.map((c) => cell(spec.cols[c], r[c]))).changes);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return n;
}
