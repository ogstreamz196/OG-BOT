// Signal plan step 5 (with step 4's check on unseen data): each market's record in each trading session, from
// the shadow trades on the Boss's PC (what the engine would have done), measured in risk (R) with fills judged
// on Vantage's bid and ask. A verdict needs MIN_TRADES; "good" and "bad" must hold on the older 70% of the
// trades AND on the newest 30% (the unseen part), so one lucky or unlucky spell can't switch a market.
// "bad" holds that market back in that session; "good" lets a practice market into the group's scan. Pure.

export type SessionId = "asia" | "london" | "overlap" | "ny" | "late";
export const SESSIONS: { id: SessionId; from: number; to: number; label: string }[] = [
  { id: "asia", from: 0, to: 7, label: "Asia (00-07 UTC)" },
  { id: "london", from: 7, to: 12, label: "London (07-12 UTC)" },
  { id: "overlap", from: 12, to: 16, label: "London + New York (12-16 UTC)" },
  { id: "ny", from: 16, to: 21, label: "New York (16-21 UTC)" },
  { id: "late", from: 21, to: 24, label: "Late (21-24 UTC)" },
];
export const sessionOf = (ms: number): SessionId => {
  const h = new Date(ms).getUTCHours();
  return (SESSIONS.find((s) => h >= s.from && h < s.to) ?? SESSIONS[0]).id;
};

/** Setups that stand for what the engine would post (not the filters' own waits: spread, blackout, quiet...). */
export const RECORD_REASONS = [
  "practice",
  "below_alert",
  "floor",
  "losing_record",
  "desk_no",
  "trial_check",
];
export const RECORD_DAYS = 30;
export const MIN_TRADES = 30;
export const GOOD_EDGE = 0.05;
export const BAD_EDGE = -0.1;
/** The website ignores a record older than this (the PC was off). */
export const RECORD_MAX_AGE_MS = 2 * 86_400_000;
export const RECORDS_KEY = "signals.records";

export type RecRow = {
  market: string;
  outcome: string | null;
  entry: number;
  stop: number;
  tp: number;
  created_at: string;
};
export type Verdict = "good" | "bad" | "neutral" | "learning";
export type MarketRecord = {
  m: string;
  s: SessionId;
  /** Filled trades, wins, average R, average R on the older 70% and on the newest 30%. */
  n: number;
  w: number;
  e: number;
  old: number;
  recent: number;
  v: Verdict;
};
export type Records = { at: string; days: number; rows: MarketRecord[] };

/** One trade's result in R: a win pays its target's distance over its risk, a stop costs 1, a flat 0. */
export function rowR(r: RecRow): number | null {
  const risk = Math.abs(Number(r.entry) - Number(r.stop));
  if (!(risk > 0)) return null;
  if (r.outcome === "win") return Math.abs(Number(r.tp) - Number(r.entry)) / risk;
  if (r.outcome === "loss") return -1;
  if (r.outcome === "flat") return 0;
  return null;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function verdictOf(n: number, e: number, old: number, recent: number): Verdict {
  if (n < MIN_TRADES) return "learning";
  if (e >= GOOD_EDGE && old > 0 && recent > 0) return "good";
  if (e <= BAD_EDGE && old < 0 && recent < 0) return "bad";
  return "neutral";
}

export function marketRecords(rows: readonly RecRow[], now = Date.now()): Records {
  const groups = new Map<string, { t: number; r: number }[]>();
  for (const row of rows) {
    const r = rowR(row);
    const t = Date.parse(row.created_at);
    if (r == null || !Number.isFinite(t)) continue;
    const key = `${row.market}|${sessionOf(t)}`;
    const g = groups.get(key) ?? [];
    g.push({ t, r: Math.max(-1, Math.min(10, r)) });
    groups.set(key, g);
  }
  const out: MarketRecord[] = [];
  for (const [key, g] of groups) {
    const [m, s] = key.split("|") as [string, SessionId];
    g.sort((a, b) => a.t - b.t);
    const cut = Math.floor(g.length * 0.7);
    const all = g.map((x) => x.r);
    const e = avg(all);
    const old = avg(all.slice(0, cut));
    const recent = avg(all.slice(cut));
    out.push({
      m,
      s,
      n: g.length,
      w: g.filter((x) => x.r > 0).length,
      e: r3(e),
      old: r3(old),
      recent: r3(recent),
      v: verdictOf(g.length, e, old, recent),
    });
  }
  out.sort((a, b) => a.m.localeCompare(b.m) || a.s.localeCompare(b.s));
  return { at: new Date(now).toISOString(), days: RECORD_DAYS, rows: out };
}

/** The saved records, if fresh enough to act on. */
export function parseRecords(v: unknown, now = Date.now()): Records | null {
  try {
    const x = (typeof v === "string" ? JSON.parse(v) : v) as Records | null;
    if (!x || !Array.isArray(x.rows) || typeof x.at !== "string") return null;
    const at = Date.parse(x.at);
    return Number.isFinite(at) && now - at <= RECORD_MAX_AGE_MS ? x : null;
  } catch {
    return null;
  }
}

/** Why a market is held back right now ("bad" in this session), else null. */
export function heldBySession(
  recs: Records | null,
  market: string,
  now = Date.now(),
): string | null {
  const s = sessionOf(now);
  const row = recs?.rows.find((r) => r.m === market && r.s === s);
  if (!row || row.v !== "bad") return null;
  const label = SESSIONS.find((x) => x.id === s)?.label ?? s;
  return `${market} loses in the ${label} session (${row.n} trades, ${row.e}R a trade, also on the newest ones)`;
}

/** Practice markets proven in this session ("good"), best first, at most `max`. */
export function provenNow(
  recs: Records | null,
  skip: ReadonlySet<string>,
  now = Date.now(),
  max = 4,
): string[] {
  const s = sessionOf(now);
  return (recs?.rows ?? [])
    .filter((r) => r.s === s && r.v === "good" && !skip.has(r.m))
    .sort((a, b) => b.e - a.e)
    .slice(0, max)
    .map((r) => r.m);
}
