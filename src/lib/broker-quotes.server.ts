// Vantage's own prices and spread, through the MetaApi connection to the
// Boss's MT5 account (mt5-autotrade.server.ts). Without MetaApi set up
// everything here returns nothing and the bot works as before.
//
// - brokerQuote: Vantage's live bid and ask for gold or bitcoin (cached 5s).
// - The spread model: once a minute the watcher records each market's spread
//   (recordSpreads), kept as a running average per UK hour of the week, plus
//   the latest reading; site_content "signals.spreads".
// - spreadAt: the typical spread for a moment (the hour-of-week average, else
//   the market's overall average, else the hand-set SPREAD_COST), which the
//   learning loop charges every trade; currentSpread: the latest reading, for
//   the spread guard.
// - commission: Raw/Pro ECN accounts pay a commission per lot as well
//   (site_content "mt5.commissionPerLot", USD per 1.0 lot round turn; 0 on a
//   Standard account), turned into price by the contract size.
import { localMt5, localName } from "./local-mt5";
import { rotating, SIGNAL_MARKETS } from "./signal-markets";

type Admin = any;

export const SPREADS_KEY = "signals.spreads";
/**
 * The small "now" copy of the spread model (2026-12-06, to cut database traffic): only this UK hour's and the
 * next hour's buckets, the overall average and the latest reading per market, about 3 KB against the full
 * model's 220 KB. The once-a-minute recording and the "right now" readers use it; the full model is merged
 * every SYNC_MS (or when the hour changes) and read, cached, by the learning loop and the results page.
 */
export const SPREADS_NOW_KEY = "signals.spreads.now";
const SYNC_MS = 10 * 60_000;
export const COMMISSION_KEY = "mt5.commissionPerLot";
/** Contract size per 1.0 lot at Vantage: gold 100 oz, bitcoin 1 BTC. */
export const CONTRACT_SIZE: Record<string, number> = { XAUUSD: 100, BTCUSD: 1 };
/** Readings averaged per bucket before older ones fade (an exponential average). */
const BUCKET_MEMORY = 120;
/** A reading older than this isn't "now". */
const CURRENT_MS = 3 * 60_000;

export type Quote = { bid: number; ask: number; mid: number; spread: number };

const quoteCache = new Map<string, { exp: number; value: Quote | null }>();
const THROTTLE_MS = 2 * 60_000;
const CLOUD_EMPTY_MS = 10 * 60_000;
const cloudEmpty = new Map<string, number>();
let throttledUntil = 0;

/**
 * The markets the spread scanner reads each minute: the signal markets only, the ones the Boss's account
 * can trade. Reading every pair in the universe (about 25 a minute, some not at Vantage) set off
 * MetaApi's rate limit, which then blocked the quotes the trades need (the Boss, 2026-12-01). Pure.
 */
export function scannedMarkets(now = Date.now()): string[] {
  // On the PC with the Boss's MT5 (local-mt5.ts) there's no rate limit: every signal market, every minute.
  if (localMt5()) return [...SIGNAL_MARKETS];
  // Gold and bitcoin every minute; the other pairs a few at a time (MetaApi's rate limit).
  const extras = SIGNAL_MARKETS.filter((m) => m !== "XAUUSD" && m !== "BTCUSD");
  return ["XAUUSD", "BTCUSD", ...rotating(extras, Math.floor(now / 60_000))];
}

/** Vantage's live bid and ask for a market, or null (no MetaApi, closed, or slow). */
export async function brokerQuote(market: string): Promise<Quote | null> {
  const hit = quoteCache.get(market);
  if (hit && hit.exp > Date.now()) return hit.value;
  const { metaApi, metaApiConfigured, brokerSymbol } = await import("./mt5-autotrade.server");
  // The Boss's own MT5 on the PC first (signal plan step 2): no API call, no rate limit.
  const local = localMt5();
  if (local) {
    const sym = brokerSymbol(market);
    const lq = await local.quote(sym === market ? localName(market) : sym).catch(() => null);
    if (lq) {
      const value = {
        bid: lq.bid,
        ask: lq.ask,
        mid: (lq.bid + lq.ask) / 2,
        spread: lq.ask - lq.bid,
      };
      quoteCache.set(market, { exp: Date.now() + 1_000, value });
      return value;
    }
  }
  // MetaApi's rate limit (429): every quote waits it out instead of making it worse.
  if (throttledUntil > Date.now()) return null;
  if (!metaApiConfigured()) return null;
  // The PC's own MT5 answers but has no price for this market, and the cloud had none either: the cloud is asked
  // again after 10 minutes, not every minute (the Boss, 2026-12-27, Supabase usage).
  if (local && (cloudEmpty.get(market) ?? 0) > Date.now()) return null;
  const res = await metaApi<{ bid?: number; ask?: number }>(
    `/symbols/${encodeURIComponent(brokerSymbol(market))}/current-price`,
    { timeoutMs: 2_500 },
  );
  if (res.status === 429) throttledUntil = Date.now() + THROTTLE_MS;
  // A symbol Vantage doesn't have: asked again only after a day (MetaApi rate-limits not-found calls).
  if (res.status === 404) {
    quoteCache.set(market, { exp: Date.now() + 86_400_000, value: null });
    return null;
  }
  const bid = Number(res.data?.bid);
  const ask = Number(res.data?.ask);
  const value =
    res.ok && bid > 0 && ask >= bid && (ask - bid) / bid < 0.02
      ? { bid, ask, mid: (bid + ask) / 2, spread: ask - bid }
      : null;
  if (local && !value) cloudEmpty.set(market, Date.now() + CLOUD_EMPTY_MS);
  quoteCache.set(market, { exp: Date.now() + (value ? 5_000 : 30_000), value });
  return value;
}

/* ── The spread model ─────────────────────────────────────────────────── */

type Bucket = { avg: number; n: number; max: number };
export type SpreadModel = {
  v: 1;
  markets: Record<
    string,
    { buckets: Record<string, Bucket>; overall?: Bucket; last?: { spread: number; at: number } }
  >;
};

/** The UK hour of the week a moment falls in, e.g. "Mon-14". */
export function weekHour(t: number): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      weekday: "short",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(t))
      .map((x) => [x.type, x.value]),
  );
  return `${p.weekday}-${Number(p.hour)}`;
}

export function parseSpreads(value: string | null | undefined): SpreadModel {
  try {
    const v = JSON.parse(value ?? "") as SpreadModel;
    if (v && v.v === 1 && v.markets) return v;
  } catch {
    /* nothing recorded yet */
  }
  return { v: 1, markets: {} };
}

/** Six significant figures: plenty for a spread, and the saved model is about half the size. Pure. */
export const sig6 = (x: number) => (Number.isFinite(x) && x !== 0 ? Number(x.toPrecision(6)) : x);

const fold = (b: Bucket | undefined, x: number): Bucket => {
  const n = Math.min((b?.n ?? 0) + 1, BUCKET_MEMORY);
  const avg = b ? b.avg + (x - b.avg) / n : x;
  return { avg: sig6(avg), n, max: sig6(Math.max(b?.max ?? 0, x)) };
};

/** A reading folded into the model (pure, so it can be tested). */
export function addReading(
  model: SpreadModel,
  market: string,
  spread: number,
  at: number,
): SpreadModel {
  const m = (model.markets[market] ??= { buckets: {} });
  const key = weekHour(at);
  m.buckets[key] = fold(m.buckets[key], spread);
  m.overall = fold(m.overall, spread);
  m.last = { spread, at };
  return model;
}

/** The UK hour of the week an hour after this moment. */
const nextWeekHour = (t: number) => weekHour(t + 3_600_000);

type NowModel = SpreadModel & { hour?: string; syncedAt?: number };

/**
 * The small "now" copy of a full model: this hour's and the next hour's buckets, the overall average and the
 * latest reading per market. typicalSpread and latestSpread give the same answers on it for this hour. Pure.
 */
export function nowSlice(model: SpreadModel, now: number): NowModel {
  const keys = [weekHour(now), nextWeekHour(now)];
  const markets: SpreadModel["markets"] = {};
  for (const [m, v] of Object.entries(model.markets)) {
    const buckets: Record<string, Bucket> = {};
    for (const k of keys) if (v.buckets[k]) buckets[k] = v.buckets[k];
    markets[m] = {
      buckets,
      ...(v.overall ? { overall: v.overall } : {}),
      ...(v.last ? { last: v.last } : {}),
    };
  }
  return { v: 1, markets, hour: keys[0], syncedAt: now };
}

/** The "now" copy folded back into the full model: its buckets, overall and latest win. Pure. */
export function mergeNow(full: SpreadModel, slice: SpreadModel): SpreadModel {
  for (const [m, v] of Object.entries(slice.markets)) {
    const into = (full.markets[m] ??= { buckets: {} });
    Object.assign(into.buckets, v.buckets);
    if (v.overall) into.overall = v.overall;
    if (v.last) into.last = v.last;
  }
  return full;
}

/** Whether the "now" copy needs the full model first: missing, a new hour, or SYNC_MS since. Pure. */
export function nowNeedsSync(slice: NowModel | null, now: number): boolean {
  return !slice || slice.hour !== weekHour(now) || !(now - (slice.syncedAt ?? 0) < SYNC_MS);
}

function parseNow(value: string | null | undefined): NowModel | null {
  if (!value) return null;
  const v = parseSpreads(value) as NowModel;
  return Object.keys(v.markets).length ? v : null;
}

/**
 * The typical spread at a moment, in price: that hour of the week's average
 * once it has a few readings, else the market's overall average, else null.
 */
export function typicalSpread(model: SpreadModel, market: string, t: number): number | null {
  const m = model.markets[market];
  if (!m) return null;
  const b = m.buckets[weekHour(t)];
  if (b && b.n >= 5) return b.avg;
  return m.overall && m.overall.n >= 5 ? m.overall.avg : null;
}

/** The latest reading if it's fresh, in price. */
export function latestSpread(model: SpreadModel, market: string, now: number): number | null {
  const last = model.markets[market]?.last;
  return last && now - last.at <= CURRENT_MS ? last.spread : null;
}

async function setting(admin: Admin, key: string): Promise<string | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  return (data as { value?: string } | null)?.value ?? null;
}

/** Records each signal market's spread at Vantage (once a minute, from the watcher). Never throws. */
export async function recordSpreads(admin: Admin, now = Date.now()): Promise<string> {
  try {
    if (await (await import("./signals-off.server")).pricesAreQuiet()) return "signals off";
    // The markets the account trades (scannedMarkets), one after another so MetaApi isn't hit all at once.
    const quotes: (readonly [string, Quote | null])[] = [];
    for (const m of scannedMarkets()) quotes.push([m, await brokerQuote(m)] as const);
    const live = quotes.filter(([, q]) => q);
    if (!live.length) return "no quotes";
    // The small "now" copy each minute; the full model (220 KB) only every 10 minutes or on a new hour.
    let slice = parseNow(await setting(admin, SPREADS_NOW_KEY));
    if (nowNeedsSync(slice, now)) {
      const full = parseSpreads(await setting(admin, SPREADS_KEY));
      if (slice) mergeNow(full, slice);
      await admin.from("site_content").upsert(
        {
          key: SPREADS_KEY,
          value: JSON.stringify(full),
          updated_at: new Date(now).toISOString(),
        },
        { onConflict: "key" },
      );
      slice = nowSlice(full, now);
    }
    for (const [m, q] of live) addReading(slice!, m, q!.spread, now);
    await admin.from("site_content").upsert(
      {
        key: SPREADS_NOW_KEY,
        value: JSON.stringify(slice),
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: "key" },
    );
    return live
      .map(([m, q]) => `${m} ${q!.spread.toFixed(m === "BTCUSD" || m === "ETHUSD" ? 1 : 4)}`)
      .join(", ");
  } catch {
    return "failed";
  }
}

/**
 * The full spread model, for spreads at any past moment (the learning loop, the results page). It changes
 * only every 10 minutes, so it's cached 10 minutes; with the "now" copy on top for this hour.
 */
export async function spreadModel(): Promise<SpreadModel> {
  try {
    const { cached } = await import("./server-cache");
    const full = await cached("signal-spreads", SYNC_MS, async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      return parseSpreads(await setting(supabaseAdmin, SPREADS_KEY));
    });
    const slice = await spreadNow();
    return mergeNow(structuredClone(full), slice);
  } catch {
    return { v: 1, markets: {} };
  }
}

/**
 * The spread model for right now (cached a minute): the small "now" copy, else the full model before the
 * first copy exists. Good for typicalSpread and latestSpread at the current moment only.
 */
export async function spreadNow(admin?: Admin): Promise<SpreadModel> {
  const read = async () => {
    const db = admin ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    return (
      parseNow(await setting(db, SPREADS_NOW_KEY)) ?? parseSpreads(await setting(db, SPREADS_KEY))
    );
  };
  try {
    if (admin) return await read();
    const { cached } = await import("./server-cache");
    return await cached("signal-spreads-now", 60_000, read);
  } catch {
    return { v: 1, markets: {} };
  }
}

/** The commission per trade, in price (0 on a Standard account or when unset). Cached a minute. */
export async function commissionPrice(market: string): Promise<number> {
  try {
    const { cached } = await import("./server-cache");
    const perLot = await cached("mt5-commission", 60_000, async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const v = Number(await setting(supabaseAdmin, COMMISSION_KEY));
      return Number.isFinite(v) && v > 0 && v < 1000 ? v : 0;
    });
    return perLot / (CONTRACT_SIZE[market] ?? 1);
  } catch {
    return 0;
  }
}

/**
 * What one trade costs at Vantage, in price: the measured average spread
 * (else the hand-set typical one) plus any commission. For the report, the
 * alert bar and the filter learning.
 */
export async function costPerTrade(market: string, fallback: number): Promise<number> {
  const [model, fee] = await Promise.all([spreadModel(), commissionPrice(market)]);
  const m = model.markets[market]?.overall;
  return (m && m.n >= 5 ? m.avg : fallback) + fee;
}
