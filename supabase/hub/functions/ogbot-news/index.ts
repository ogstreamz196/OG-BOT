// ogbot-news: OG B0T's economic calendar with the released numbers (the Boss, 2026-12-10: "use Apify… optimise it and
// make it the best"). The free Forex Factory feed the bot used only has the times; this one also has the ACTUAL result
// next to the forecast seconds after a release, so the signals can tell a beat from a miss (trade-signal-extras.ts
// newsSurprise) instead of only sitting the release out.
//
// Source: Investing.com's public calendar, read by an Apify actor with the hub's APIFY_API_TOKEN. High-impact events of
// the currencies the bot trades. Stored in the hub (ogbot_feed.calendar, supabase/hub/08_news_calendar.sql).
//
//   GET                                   -> { events: [...], week_at, today_at }   public (public economic data), cached 30s
//   GET ?feed=headlines                   -> { headlines: [...], news_at }          public market headlines (Apify Google News)
//   POST { action: "refresh", scope: "today" | "week" | "news" }   hub server key only (the same check as ogstreamz-metaapi)
//
// Headlines (the Boss, 2026-12-10: "Utilise my APIFY_API_TOKEN as much as u can to give the best signals"): the
// UNSCHEDULED moves the calendar never sees, read by a Google News Apify actor and scored cautiously by the signals
// (src/lib/headline-sentiment.ts). Shares the same refreshes table, daily cap, cost cap and 6-hour credit pause.
//
// No timers anywhere: the bot asks for a refresh when the week is stale (12 hours) or when a release it cares about has
// just passed with no actual yet (economicCalendar in trade-signal-context.server.ts). Refreshes are rate-limited here
// (today: every 3 minutes, week: every 6 hours, at most 80 a day) and every run has a cost cap, so it can't overspend.
// Fail-safe (the Boss, 2026-12-10): when Apify's credit is used up, refreshes stop for 6 hours at a time (note 'paused')
// and the bot carries on with the free Forex Factory calendar (economicCalendar falls back once the week is stale).
// Deployed with JWT checks off: the hub's new secret keys aren't JWTs; this checks the caller itself.
import postgres from "npm:postgres@3.4.5";

const env = (k: string) => Deno.env.get(k)?.trim() || "";
const reply = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", ...extra },
  });
const sql = postgres(env("SUPABASE_DB_URL"), { max: 2, idle_timeout: 20, prepare: false });

const ACTOR = "pintostudio~economic-calendar-data-investing-com";
const COUNTRIES = [
  "united states",
  "euro zone",
  "germany",
  "united kingdom",
  "japan",
  "australia",
  "canada",
  "switzerland",
  "new zealand",
  "china",
];
// Market headlines (the Boss, 2026-12-10: "Utilise my APIFY_API_TOKEN as much as u can"). The Google News actor slug
// is an env var so it can be corrected without a redeploy if the account uses a different one; this default is a
// pay-per-result Google News scraper. Its input/output are read loosely below so a slightly different actor still works.
const NEWS_ACTOR = env("OGBOT_NEWS_ACTOR") || "quintuple_quidnunc~google-news-serp-api";
const NEWS_QUERY =
  env("OGBOT_NEWS_QUERY") ||
  "gold price OR bitcoin OR crypto OR federal reserve OR inflation OR interest rates OR dollar";
const NEWS_EVERY_MS = 10 * 60_000;
const NEWS_MAX = 40;
const TODAY_EVERY_MS = 3 * 60_000;
const WEEK_EVERY_MS = 6 * 3600_000;
const DAILY_CAP = 80;
const PAUSE_MS = 6 * 3600_000;
const creditGone = (status: number, msg: string) =>
  status === 402 ||
  (!/concurren/i.test(msg) && /usage|credit|payment|insufficient|limit exceeded/i.test(msg));

const trusted = new Map<string, number>();
const sha = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
async function isHubServer(req: Request): Promise<boolean> {
  const key =
    req.headers.get("apikey")?.trim() ||
    req.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim() ||
    "";
  if (!key || key.startsWith("sb_publishable_")) return false;
  if (key === env("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const h = await sha(key);
  if ((trusted.get(h) ?? 0) > Date.now()) return true;
  try {
    const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/admin/users?per_page=1`, {
      headers: {
        apikey: key,
        ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      },
      signal: AbortSignal.timeout(5_000),
    });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  trusted.set(h, Date.now() + 10 * 60_000);
  return true;
}

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);
/** "09/12/2026" + "15:00" (GMT) -> ms, or NaN for "All Day" / "Tentative". */
export function eventTime(date: string, time: string): number {
  const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(date ?? "").trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (!d || !t) return NaN;
  return Date.UTC(+d[3], +d[2] - 1, +d[1], +t[1], +t[2]);
}
const val = (v: unknown) => {
  const s = v == null ? "" : String(v).trim();
  return s && s !== "-" ? s.slice(0, 40) : null;
};

/** Which of the signals' topics a headline is about (one row is stored per topic it matches). */
export function headlineTopics(title: string): string[] {
  const t = String(title ?? "");
  const out: string[] = [];
  if (/\b(gold|xau|bullion)\b/i.test(t)) out.push("gold");
  if (/\b(bitcoin|btc|ethereum|eth|crypto|solana|\bxrp\b|ripple|dogecoin|litecoin)\b/i.test(t))
    out.push("crypto");
  if (
    /\b(dollar|usd|fed|federal reserve|inflation|cpi|pce|jobs|payroll|rate cut|rate hike|interest rate|treasury|yield)\b/i.test(
      t,
    )
  )
    out.push("usd");
  return out;
}

/** A published time from whatever key the actor used, as ms. NaN when there's nothing usable (then "now" is used). */
export function headlineTime(it: Record<string, unknown>): number {
  const raw =
    it.publishedAt ??
    it.published ??
    it.date ??
    it.time ??
    it.isoDate ??
    it.publishTime ??
    it.datePublished ??
    it.pubDate;
  if (raw == null) return NaN;
  if (typeof raw === "number") return raw > 1e12 ? raw : raw * 1000; // seconds or ms
  const n = Date.parse(String(raw));
  return Number.isFinite(n) ? n : NaN;
}

const pick = (it: Record<string, unknown>, keys: string[]) => {
  for (const k of keys) {
    const v = it[k];
    if (v != null && String(v).trim()) return String(v).trim();
  }
  return "";
};

/** Fetch and store market headlines through the Apify Google News actor. Returns what refresh() records. */
async function runNews(
  key: string,
): Promise<{ ok?: boolean; items?: number; cost_usd?: number; credit?: string; error?: string }> {
  const input = {
    query: NEWS_QUERY,
    keyword: NEWS_QUERY,
    keywords: NEWS_QUERY,
    searchTerms: NEWS_QUERY,
    language: "en-US",
    region: "US",
    maxItems: NEWS_MAX,
    maxResults: NEWS_MAX,
    maxArticles: NEWS_MAX,
    limit: NEWS_MAX,
  };
  const q = new URLSearchParams({
    waitForFinish: "100",
    timeout: "110",
    memory: "1024",
    maxTotalChargeUsd: "0.3",
  });
  const r = await fetch(`https://api.apify.com/v2/acts/${NEWS_ACTOR}/runs?${q}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(115_000),
  });
  const body = (await r.json().catch(() => ({}))) as any;
  const run = body?.data;
  if (!r.ok || run?.status !== "SUCCEEDED") {
    const why = String(
      run?.statusMessage ?? `${body?.error?.type ?? ""} ${body?.error?.message ?? r.status}`,
    ).trim();
    if (!r.ok && creditGone(r.status, why)) return { credit: why };
    return { error: `Apify run ${run?.status ?? r.status}: ${why}`.slice(0, 180) };
  }
  const items = await fetch(
    `https://api.apify.com/v2/datasets/${run.defaultDatasetId}/items?clean=true&limit=200`,
    {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(20_000),
    },
  ).then((x) => x.json());
  const now = Date.now();
  let saved = 0;
  for (const it of (Array.isArray(items) ? items : []) as Record<string, unknown>[]) {
    const title = pick(it, ["title", "text", "headline", "name"])
      .replace(/\s+/g, " ")
      .slice(0, 200);
    if (!title) continue;
    const url = pick(it, ["url", "link", "href", "articleUrl"]).slice(0, 500) || null;
    const source =
      pick(it, ["source", "publisher", "sourceName", "sourceTitle", "domain"]).slice(0, 80) || null;
    let at = headlineTime(it);
    if (!Number.isFinite(at) || at > now + 3600_000 || at < now - 3 * 86_400_000) at = now; // drop nonsense, keep as "now"
    for (const topic of headlineTopics(title)) {
      const id = (await sha(`${topic}|${url || title}`)).slice(0, 48);
      await sql`insert into ogbot_feed.headlines (id, at, topic, title, url, source, updated_at)
        values (${id}, ${new Date(at)}, ${topic}, ${title}, ${url}, ${source}, now())
        on conflict (id) do update set title = excluded.title, source = excluded.source, updated_at = now()`;
      saved++;
    }
  }
  // Keep the table small: headlines older than two days never steer a trade.
  await sql`delete from ogbot_feed.headlines where at < now() - interval '2 days'`;
  const cost = Math.round(Number(run.usageTotalUsd ?? 0) * 10000) / 10000;
  console.log("[ogbot-news] headlines", saved, cost);
  return { ok: true, items: saved, cost_usd: cost };
}

async function refresh(scope: "today" | "week" | "news") {
  const every =
    scope === "news" ? NEWS_EVERY_MS : scope === "today" ? TODAY_EVERY_MS : WEEK_EVERY_MS;
  const [last] =
    await sql`select at from ogbot_feed.refreshes where scope = ${scope} order by at desc limit 1`;
  if (last && Date.now() - new Date(last.at).getTime() < every) return { skipped: "too soon" };
  const [{ n }] =
    await sql`select count(*)::int as n from ogbot_feed.refreshes where at > now() - interval '1 day'`;
  if (n >= DAILY_CAP) return { skipped: "daily cap" };
  const [paused] =
    await sql`select at from ogbot_feed.refreshes where note like 'paused%' and at > ${new Date(Date.now() - PAUSE_MS)} limit 1`;
  if (paused) return { skipped: "Apify credit used up; trying again later" };
  const [row] = await sql`insert into ogbot_feed.refreshes (scope) values (${scope}) returning id`;
  const key = env("APIFY_API_TOKEN");
  if (!key) {
    await sql`update ogbot_feed.refreshes set note = 'no APIFY_API_TOKEN' where id = ${row.id}`;
    return { error: "APIFY_API_TOKEN isn't set on the hub" };
  }
  if (scope === "news") {
    try {
      const res = await runNews(key);
      if (res.credit) {
        await sql`update ogbot_feed.refreshes set note = ${`paused: ${res.credit}`.slice(0, 200)} where id = ${row.id}`;
        return { skipped: "Apify credit used up; paused for 6 hours" };
      }
      if (res.error) {
        await sql`update ogbot_feed.refreshes set note = ${res.error.slice(0, 200)} where id = ${row.id}`;
        return { error: res.error };
      }
      await sql`update ogbot_feed.refreshes set ok = true, items = ${res.items ?? 0}, cost_usd = ${res.cost_usd ?? 0} where id = ${row.id}`;
      newsCache = null;
      return { ok: true, items: res.items ?? 0, cost_usd: res.cost_usd ?? 0 };
    } catch (e) {
      await sql`update ogbot_feed.refreshes set note = ${String((e as Error).message).slice(0, 200)} where id = ${row.id}`;
      return { error: (e as Error).message };
    }
  }
  const now = Date.now();
  const input = {
    importances: "high",
    countries: COUNTRIES,
    fromDate: ymd(scope === "today" ? now - 3600_000 : now - 86_400_000),
    toDate: ymd(scope === "today" ? now : now + 7 * 86_400_000),
  };
  const q = new URLSearchParams({
    waitForFinish: "100",
    timeout: "110",
    memory: "1024",
    maxTotalChargeUsd: scope === "today" ? "0.4" : "1.5",
  });
  try {
    const r = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/runs?${q}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(115_000),
    });
    const body = (await r.json().catch(() => ({}))) as any;
    const run = body?.data;
    if (!r.ok || run?.status !== "SUCCEEDED") {
      const why = String(
        run?.statusMessage ?? `${body?.error?.type ?? ""} ${body?.error?.message ?? r.status}`,
      ).trim();
      if (!r.ok && creditGone(r.status, why)) {
        await sql`update ogbot_feed.refreshes set note = ${`paused: ${why}`.slice(0, 200)} where id = ${row.id}`;
        return { skipped: "Apify credit used up; paused for 6 hours" };
      }
      await sql`update ogbot_feed.refreshes set note = ${why.slice(0, 200)} where id = ${row.id}`;
      return { error: `Apify run ${run?.status ?? r.status}` };
    }
    const items = await fetch(
      `https://api.apify.com/v2/datasets/${run.defaultDatasetId}/items?clean=true&limit=1000`,
      {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(20_000),
      },
    ).then((x) => x.json());
    let saved = 0;
    for (const it of Array.isArray(items) ? items : []) {
      const at = eventTime(it.date, it.time);
      const id = Number(it.id);
      const title = String(it.event ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      const currency = String(it.currency ?? "")
        .toUpperCase()
        .slice(0, 3);
      if (!Number.isFinite(at) || !Number.isFinite(id) || !title || !/^[A-Z]{3}$/.test(currency))
        continue;
      await sql`insert into ogbot_feed.calendar (id, at, currency, zone, impact, title, actual, forecast, previous, updated_at)
        values (${id}, ${new Date(at)}, ${currency}, ${String(it.zone ?? "").slice(0, 40)}, 'High', ${title}, ${val(it.actual)}, ${val(it.forecast)}, ${val(it.previous)}, now())
        on conflict (id) do update set at = excluded.at, title = excluded.title, actual = coalesce(excluded.actual, ogbot_feed.calendar.actual),
          forecast = coalesce(excluded.forecast, ogbot_feed.calendar.forecast), previous = coalesce(excluded.previous, ogbot_feed.calendar.previous), updated_at = now()`;
      saved++;
    }
    const cost = Math.round(Number(run.usageTotalUsd ?? 0) * 10000) / 10000;
    await sql`update ogbot_feed.refreshes set ok = true, items = ${saved}, cost_usd = ${cost} where id = ${row.id}`;
    cache = null;
    console.log("[ogbot-news] refresh", scope, saved, cost);
    return { ok: true, items: saved, cost_usd: cost };
  } catch (e) {
    await sql`update ogbot_feed.refreshes set note = ${String((e as Error).message).slice(0, 200)} where id = ${row.id}`;
    return { error: (e as Error).message };
  }
}

let newsCache: { exp: number; body: unknown } | null = null;
async function headlines() {
  if (newsCache && newsCache.exp > Date.now()) return newsCache.body;
  const rows =
    await sql`select extract(epoch from at)::bigint * 1000 as at, topic, title, url, source
    from ogbot_feed.headlines where at > now() - interval '2 days' order by at desc limit 200`;
  const [last] =
    await sql`select max(at) as at from ogbot_feed.refreshes where ok and scope = 'news'`;
  const body = {
    headlines: rows.map((r) => ({
      at: Number(r.at),
      topic: r.topic,
      title: r.title,
      url: r.url,
      source: r.source,
    })),
    news_at: last?.at ? new Date(last.at).getTime() : null,
  };
  newsCache = { exp: Date.now() + 30_000, body };
  return body;
}

let cache: { exp: number; body: unknown } | null = null;
async function calendar() {
  if (cache && cache.exp > Date.now()) return cache.body;
  const events =
    await sql`select id, extract(epoch from at)::bigint * 1000 as at, currency, impact, title, actual, forecast, previous
    from ogbot_feed.calendar where at > now() - interval '1 day' and at < now() + interval '8 days' order by at`;
  const last =
    await sql`select scope, max(at) as at from ogbot_feed.refreshes where ok group by scope`;
  const by = Object.fromEntries(last.map((x) => [x.scope, new Date(x.at).getTime()]));
  const body = {
    events: events.map((e) => ({ ...e, id: Number(e.id), at: Number(e.at) })),
    week_at: by.week ?? null,
    today_at: by.today ?? null,
  };
  cache = { exp: Date.now() + 30_000, body };
  return body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return reply({}, 204, {
      "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    });
  try {
    if (req.method === "GET") {
      const feed = new URL(req.url).searchParams.get("feed");
      const body = feed === "headlines" ? await headlines() : await calendar();
      return reply(body, 200, { "Cache-Control": "public, max-age=30" });
    }
    if (req.method !== "POST") return reply({ error: "GET or POST" }, 405);
    if (!(await isHubServer(req))) return reply({ error: "not allowed" }, 401);
    const b = await req.json().catch(() => ({}));
    if (b?.action !== "refresh") return reply({ error: "Unknown action (refresh)" }, 400);
    const scope = b.scope === "week" ? "week" : b.scope === "news" ? "news" : "today";
    return reply(await refresh(scope));
  } catch (e) {
    return reply({ error: (e as Error).message }, 500);
  }
});
