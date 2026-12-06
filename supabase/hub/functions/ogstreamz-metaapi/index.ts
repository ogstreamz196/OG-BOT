// ogstreamz-metaapi: the Boss's MetaApi account (MT5 for the signals bot), kept in the OGSTREAMZ hub so
// its token never sits in OG B0T's own settings (independent of Lovable). It only forwards a fixed list of
// account calls the bot makes, for the one account in METAAPI_ACCOUNT_ID. Callers must hold a hub
// server key (the same check as ogstreamz-ai). Never returns, logs or stores the token.
//
//   POST { method: "GET"|"POST", path, body?, query? }   with the hub service key
//
// Trading calls go to the client API. Historical candles (read only) go to the market-data API, with
// startTime and limit as the only query keys.
//
// Candles are rationed (the Boss, 2026-12-06: MetaApi was refusing about 3,500 candle reads an hour with "too many
// concurrent historical requests", which slowed the account calls behind them): each answer is kept for a
// while (CANDLE_TTL_MS by timeframe), identical reads share one request, at most CANDLE_CONCURRENCY run at
// once, and after a 429 candles pause for CANDLE_PAUSE_MS without calling MetaApi. Account calls are untouched.
//
// Secrets (Edge Function secrets): METAAPI_TOKEN, METAAPI_ACCOUNT_ID, METAAPI_REGION (default new-york).
// Deployed with JWT checks off: the hub's new secret keys aren't JWTs; this checks the caller itself.

const env = (k: string) => Deno.env.get(k)?.trim() || "";
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** The calls the bot makes, and nothing else. */
const ALLOWED: { method: string; re: RegExp }[] = [
  { method: "GET", re: /^\/account-information$/ },
  { method: "GET", re: /^\/positions$/ },
  { method: "GET", re: /^\/orders$/ },
  { method: "POST", re: /^\/trade$/ },
  { method: "GET", re: /^\/history-deals\/position\/[A-Za-z0-9_-]{1,40}$/ },
  { method: "GET", re: /^\/symbols\/[A-Za-z0-9._-]{1,30}\/current-price$/ },
  { method: "GET", re: /^\/symbols\/[A-Za-z0-9._-]{1,30}\/specification$/ },
  { method: "GET", re: /^\/historical-market-data\/symbols\/[A-Za-z0-9._-]{1,30}\/timeframes\/[0-9a-zA-Z]{1,5}\/candles$/ },
];

/** Query keys a candle read may send. Anything else is refused. */
function candleQuery(q: unknown): URLSearchParams | null {
  const out = new URLSearchParams();
  if (q === undefined) return out;
  if (!q || typeof q !== "object") return null;
  for (const [k, v] of Object.entries(q as Record<string, unknown>)) {
    const s = String(v);
    if (k === "startTime" && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(s)) out.set(k, s);
    else if (k === "limit" && /^\d{1,4}$/.test(s) && Number(s) <= 1000) out.set(k, s);
    else return null;
  }
  return out;
}

const CANDLE_CONCURRENCY = 2;
const CANDLE_PAUSE_MS = 60_000;
const CANDLE_TTL_MS: Record<string, number> = {
  "1m": 20_000,
  "5m": 60_000,
  "15m": 120_000,
  "30m": 180_000,
  "1h": 300_000,
  "4h": 900_000,
  "1d": 1_800_000,
};
const candleCache = new Map<string, { at: number; body: unknown }>();
const candleInflight = new Map<string, Promise<{ ok: boolean; status: number; data: unknown }>>();
let candlesRunning = 0;
let candlesPausedUntil = 0;
const ttlOf = (path: string) => CANDLE_TTL_MS[/\/timeframes\/([^/]+)\//.exec(path)?.[1] ?? ""] ?? 60_000;

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Callers proven to hold a hub secret key, by hash, for ten minutes (as ogstreamz-ai does).
const trusted = new Map<string, number>();
async function isHubServer(req: Request): Promise<boolean> {
  const key =
    req.headers.get("apikey")?.trim() ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";
  if (!key || key.startsWith("sb_publishable_")) return false;
  if (key === env("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const h = await sha(key);
  if ((trusted.get(h) ?? 0) > Date.now()) return true;
  try {
    const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: key, ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }) },
      signal: AbortSignal.timeout(5_000),
    });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  trusted.set(h, Date.now() + 10 * 60_000);
  return true;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  if (!(await isHubServer(req))) return reply({ error: "not allowed" }, 401);
  const token = env("METAAPI_TOKEN");
  const account = env("METAAPI_ACCOUNT_ID");
  if (!token || !account) return reply({ error: "MetaApi isn't set up in the hub" }, 503);
  let b: { method?: string; path?: string; body?: unknown; query?: unknown };
  try {
    b = await req.json();
  } catch {
    return reply({ error: "bad body" }, 400);
  }
  const method = (b.method ?? "GET").toUpperCase();
  const path = String(b.path ?? "");
  if (!ALLOWED.some((a) => a.method === method && a.re.test(path))) return reply({ error: "call not allowed" }, 400);
  const isCandles = path.startsWith("/historical-market-data/");
  const qs = isCandles ? candleQuery(b.query) : b.query === undefined ? new URLSearchParams() : null;
  if (!qs) return reply({ error: "query not allowed" }, 400);
  const region = (env("METAAPI_REGION") || "new-york").replace(/[^a-z0-9-]/gi, "");
  const host = isCandles ? "mt-market-data-client-api-v1" : "mt-client-api-v1";
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const url = `https://${host}.${region}.agiliumtrade.ai/users/current/accounts/${encodeURIComponent(account)}${path}${query}`;
  if (isCandles) {
    const key = path + query;
    const hit = candleCache.get(key);
    const now = Date.now();
    if (hit && now - hit.at < ttlOf(path)) return reply({ ok: true, status: 200, data: hit.body, cached: true }, 200);
    const busy = now < candlesPausedUntil || candlesRunning >= CANDLE_CONCURRENCY;
    if (busy && !candleInflight.has(key)) {
      // A slightly old answer beats none; otherwise the caller falls through to its next price source.
      if (hit && now - hit.at < ttlOf(path) * 5) return reply({ ok: true, status: 200, data: hit.body, cached: true }, 200);
      return reply({ ok: false, status: 429, data: null, local: true }, 200);
    }
    let job = candleInflight.get(key);
    if (!job) {
      candlesRunning++;
      job = (async () => {
        try {
          const res = await fetch(url, { headers: { "auth-token": token }, signal: AbortSignal.timeout(20_000) });
          const data = await res.json().catch(() => null);
          if (res.ok) candleCache.set(key, { at: Date.now(), body: data });
          else if (res.status === 429) {
            if (Date.now() >= candlesPausedUntil) console.log(`metaapi candles paused 60s after a 429 (${path})`);
            candlesPausedUntil = Date.now() + CANDLE_PAUSE_MS;
          } else console.log(`metaapi GET ${path} -> ${res.status}`);
          return { ok: res.ok, status: res.status, data };
        } catch {
          return { ok: false, status: 0, data: null };
        } finally {
          candlesRunning--;
          candleInflight.delete(key);
        }
      })();
      candleInflight.set(key, job);
      if (candleCache.size > 400) candleCache.delete(candleCache.keys().next().value!);
    }
    return reply(await job, 200);
  }
  try {
    const res = await fetch(url, {
      method,
      headers: { "auth-token": token, "Content-Type": "application/json" },
      body: b.body === undefined ? undefined : JSON.stringify(b.body),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      // Logged for diagnosis: the status, the call and MetaApi's message (cut short). Never the token.
      const msg = typeof (data as { message?: unknown } | null)?.message === "string"
        ? String((data as { message: string }).message).slice(0, 160)
        : "";
      console.log(`metaapi ${method} ${path} -> ${res.status} ${msg}`);
    }
    return reply({ ok: res.ok, status: res.status, data }, 200);
  } catch {
    return reply({ ok: false, status: 0, data: null }, 200);
  }
});
