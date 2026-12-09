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

/**
 * Only practice shadows count: the raw setups of markets the group doesn't get. Shadows the filters held back
 * (below the bar, the floor, a losing record, the desk's no) are the losers by selection, so a market judged on
 * them looked like it always loses (gold came out "bad" in every session, 2026-12-09). The markets the group
 * does get are judged on their real posted results by the gate (signal-gate.ts) instead.
 */
export const RECORD_REASONS = ["practice"];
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
export type Records = {
  at: string;
  days: number;
  rows: MarketRecord[];
  /** The Boss's own calls from the daily report ("on" lets it through, "off" holds it back), by "MARKET|session". */
  overrides?: Record<string, "on" | "off">;
};
export const OVERRIDES_KEY = "signals.records.overrides";
export const overrideKey = (m: string, s: SessionId) => `${m}|${s}`;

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
  const label = SESSIONS.find((x) => x.id === s)?.label ?? s;
  const o = recs?.overrides?.[overrideKey(market, s)];
  if (o === "on") return null;
  if (o === "off")
    return `${market} is switched off in the ${label} session (your call in the daily report)`;
  const row = recs?.rows.find((r) => r.m === market && r.s === s);
  if (!row || row.v !== "bad") return null;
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
  const o = (m: string) => recs?.overrides?.[overrideKey(m, s)];
  return (recs?.rows ?? [])
    .filter(
      (r) => r.s === s && !skip.has(r.m) && o(r.m) !== "off" && (r.v === "good" || o(r.m) === "on"),
    )
    .sort((a, b) => b.e - a.e)
    .slice(0, max)
    .map((r) => r.m);
}

/* ── The daily report (signal plan step 8) ─────────────────────────────── */

export type ReportButton = { text: string; callback_data: string };
const sessLabel = (s: SessionId) =>
  ({ asia: "Asia", london: "London", overlap: "London+NY", ny: "New York", late: "Late" })[s];
const fmtR = (e: number) => `${e >= 0 ? "+" : ""}${e.toFixed(2)}R`;

/** The Boss's records card: proven and held-back market-sessions, what changed, and a button for each. Pure. */
export function recordsCard(
  recs: Records | null,
  prev: Record<string, Verdict> | null,
  now = Date.now(),
): { text: string; buttons: ReportButton[][] } {
  if (!recs)
    return {
      text: "📊 Market records\nNothing yet: the PC works them out every 15 minutes once it's running.",
      buttons: [[{ text: "↻ Refresh", callback_data: "pc:rec:show" }]],
    };
  const o = recs.overrides ?? {};
  const good = recs.rows.filter((r) => r.v === "good").sort((a, b) => b.e - a.e);
  const bad = recs.rows.filter((r) => r.v === "bad").sort((a, b) => a.e - b.e);
  const line = (r: MarketRecord) =>
    `${r.m} ${sessLabel(r.s)} ${fmtR(r.e)} (${r.n} trades, ${Math.round((100 * r.w) / r.n)}% won)`;
  const changes: string[] = [];
  if (prev)
    for (const r of recs.rows) {
      const was = prev[overrideKey(r.m, r.s)];
      if (r.v === was || (r.v !== "good" && r.v !== "bad")) continue;
      changes.push(
        `${r.v === "good" ? "✅ now proven" : "⛔ now held back"}: ${r.m} ${sessLabel(r.s)} ${fmtR(r.e)}`,
      );
    }
  const calls = Object.entries(o);
  const text = [
    `📊 Market records, ${new Date(now).toLocaleDateString("en-GB", { timeZone: "Europe/London" })}`,
    `Last ${recs.days} days of practice and held-back setups, fills on Vantage's bid and ask. A verdict holds on the newest trades too.`,
    "",
    `✅ Proven (${good.length}): let into the group in that session`,
    ...good.slice(0, 8).map((r) => `• ${line(r)}`),
    "",
    `⛔ Held back (${bad.length}): not posted in that session`,
    ...bad.slice(0, 8).map((r) => `• ${line(r)}`),
    ...(changes.length ? ["", "Since yesterday:", ...changes.slice(0, 8)] : []),
    ...(calls.length
      ? [
          "",
          "Your calls:",
          ...calls.map(
            ([k, v]) => `• ${k.replace("|", " ")}: ${v === "on" ? "allowed" : "switched off"}`,
          ),
        ]
      : []),
    "",
    'Your call wins: ✅ Allow or ⛔ Stop one, ↩️ Undo to put it back on automatic. (Practice markets join the group only while "pairs" is on.)',
  ].join("\n");
  const buttons: ReportButton[][] = [];
  for (const [k] of calls.slice(0, 6)) {
    const [m, s] = k.split("|");
    buttons.push([
      { text: `↩️ Undo ${m} ${sessLabel(s as SessionId)}`, callback_data: `pc:rec:auto:${m}:${s}` },
    ]);
  }
  for (const r of bad.slice(0, 4))
    if (!o[overrideKey(r.m, r.s)])
      buttons.push([
        { text: `✅ Allow ${r.m} ${sessLabel(r.s)}`, callback_data: `pc:rec:on:${r.m}:${r.s}` },
      ]);
  for (const r of good.slice(0, 4))
    if (!o[overrideKey(r.m, r.s)])
      buttons.push([
        { text: `⛔ Stop ${r.m} ${sessLabel(r.s)}`, callback_data: `pc:rec:off:${r.m}:${r.s}` },
      ]);
  buttons.push([{ text: "↻ Refresh", callback_data: "pc:rec:show" }]);
  return { text: text.slice(0, 4000), buttons };
}

/** The verdicts as "MARKET|session" → verdict, kept to show tomorrow what changed. Pure. */
export const verdictMap = (recs: Records): Record<string, Verdict> =>
  Object.fromEntries(recs.rows.map((r) => [overrideKey(r.m, r.s), r.v]));

/** A tap "pc:rec:<on|off|auto>:<market>:<session>", checked. Pure. */
export function parseRecTap(
  data: string,
): { kind: "on" | "off" | "auto"; market: string; session: SessionId } | null {
  const [, rec, kind, market, session] = data.split(":");
  if (rec !== "rec" || !["on", "off", "auto"].includes(kind)) return null;
  if (!/^[A-Z0-9]{3,10}$/.test(market ?? "") || !SESSIONS.some((x) => x.id === session))
    return null;
  return { kind: kind as "on" | "off" | "auto", market, session: session as SessionId };
}
