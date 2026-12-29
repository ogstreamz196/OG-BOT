// Auto-trading the Boss's own Vantage MT5 account through MetaApi.
//
// Every 70%+ gold or bitcoin alert the scanner posts to the signals chat
// places one trade: 0.01 lot with its Quick Scalp as the take profit (market
// orders now; limit and stop entries as pending orders that expire with the
// signal). No stop loss at the broker (the Boss, 2026-11-28: "orders go to
// Vantage, it's all manually sent unless it's TP; only the TP is set at
// Vantage and moved as we chase it, with the stop loss slowly behind"): the
// stop is the bot's own, kept in mt5_trades.stop_loss and trailed with the
// signal, and guardHiddenStops closes the position at market when Vantage's
// price reaches it (a buy on the bid, a sell on the ask) or the signal ends. The minute watcher then follows each trade to
// its close and the copy-trade bot announces opens and closes.
//
// Off until the Boss switches it on (site_content "mt5.autotrade" = "on").
// Needs METAAPI_TOKEN and METAAPI_ACCOUNT_ID (the account is added and
// deployed in the MetaApi dashboard, so the MT5 password never touches this
// app); METAAPI_REGION defaults to new-york. Broker symbols can be renamed
// with MT5_SYMBOL_XAUUSD / MT5_SYMBOL_BTCUSD (Vantage default: same names).
// Never throws into the signal flow, and never logs the token.
import { safetyRead } from "./signals-off";
import type { SignalPlan } from "./trade-signal-context.server";
import { SIGNAL_MARKETS } from "./signal-markets";
import * as risk from "./risk-sizing";
import { BROKER_SYMBOLS, confidenceLabel } from "./trade-signal";
import { linkedAccountId, loadLinkedAccount } from "./mt5-link.server";
import { hubFunction, hubMetaApiSet } from "./ai-keys.server";

type Admin = any;

export const MT5_TABLE = "mt5_trades";
export const AUTOTRADE_KEY = "mt5.autotrade";
export const COPY_LINK_KEY = "mt5.copyLink";
export const AUTOTRADE_LOT = 0.01;
export const AUTOTRADE_MIN_CONFIDENCE = 70;
/** A hedge's floor on the Boss's account: the hedge step's own (HEDGE_MIN_CONFIDENCE in signal-broadcast). */
export const HEDGE_TRADE_MIN_CONFIDENCE = 55;
// Markets the Boss's account trades. Gold and bitcoin only: the other markets are signal-only until the
// Boss confirms their Vantage contract sizes (pair-universe.ts). SIGNAL_MARKETS is for posting.
// Gold and bitcoin, plus the diversified pairs (the Boss, 2026-11-30: "try different pairs, prioritise confidence").
// A pair must pass the contract-size check against Vantage's own specification before it trades.
const MARKETS: string[] = ["XAUUSD", "BTCUSD", ...Object.keys(BROKER_SYMBOLS)];
const CORE_MARKETS = ["XAUUSD", "BTCUSD"];

const specCache = new Map<string, { exp: number; size: unknown }>();
/** Vantage's contract size for a symbol (from its specification, cached an hour), or undefined when unknown. Never throws. */
export async function brokerContractSize(symbol: string): Promise<unknown> {
  const hit = specCache.get(symbol);
  if (hit && hit.exp > Date.now()) return hit.size;
  try {
    const r = await metaApi<{ contractSize?: unknown }>(
      `/symbols/${encodeURIComponent(symbol)}/specification`,
      {
        timeoutMs: 5_000,
      },
    );
    const size = r.ok ? r.data?.contractSize : undefined;
    specCache.set(symbol, { exp: Date.now() + 3_600_000, size });
    return size;
  } catch {
    return undefined;
  }
}

export type Mt5Trade = {
  id: string;
  setup_key: string;
  market: string;
  label: string;
  symbol: string;
  direction: "BUY" | "SELL";
  order_type: string;
  volume: number;
  entry: number;
  stop_loss: number;
  take_profit: number;
  confidence_pct: number | null;
  ticket: string | null;
  status: "pending" | "open" | "closed" | "cancelled" | "failed";
  error: string | null;
  profit: number | null;
  expires_at: string | null;
  opened_at: string | null;
  closed_at: string | null;
  created_at: string;
  /** A flood or HFT order (copy bot only, never a signal). */
  flood?: boolean | null;
};

/* ── MetaApi ──────────────────────────────────────────────────────────── */

/**
 * Whether MetaApi can be reached: directly (a token and account here), or through the OGSTREAMZ hub's
 * ogstreamz-metaapi function, which keeps the token in the hub (independent of Lovable).
 */
export function metaApiConfigured(): boolean {
  return (!!process.env["METAAPI_TOKEN"] && !!linkedAccountId()) || hubMetaApiSet();
}

function base(): string {
  const region = (process.env["METAAPI_REGION"] || "new-york").replace(/[^a-z0-9-]/gi, "");
  const account = encodeURIComponent(linkedAccountId() ?? "");
  return `https://mt-client-api-v1.${region}.agiliumtrade.ai/users/current/accounts/${account}`;
}

/** One MetaApi call; `{ ok, data }` and never throws. The token is never logged. */
export async function metaApi<T = unknown>(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; timeoutMs?: number } = {},
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const token = process.env["METAAPI_TOKEN"];
  if (!token || !linkedAccountId()) {
    // No token here: the call goes through the hub, which holds it (only the calls it allows).
    if (!hubMetaApiSet()) return { ok: false, status: 0, data: null };
    // Signals off and nothing live: the PC's timers make no price or balance reads (signals-off.ts). Orders and
    // the reads that look after positions always go.
    if ((init.method ?? "GET") === "GET" && !safetyRead(path)) {
      const { engineIsQuiet } = await import("./signals-off.server");
      if (await engineIsQuiet()) return { ok: false, status: 0, data: null };
    }
    const r = await hubFunction<T>(
      "ogstreamz-metaapi",
      { method: init.method ?? "GET", path, body: init.body },
      init.timeoutMs ?? 15_000,
    );
    if (!r) return { ok: false, status: 0, data: null };
    return { ok: r.status >= 200 && r.status < 300, status: r.status, data: r.data };
  }
  try {
    const res = await fetch(`${base()}${path}`, {
      method: init.method ?? "GET",
      headers: { "auth-token": token, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
    });
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

export type AccountInfo = {
  balance?: number;
  equity?: number;
  currency?: string;
  broker?: string;
  server?: string;
  login?: number;
};

/** The real account's balance as the signals chat shows it. Pure. */
export function realBalanceLine(balance: number): string {
  const text = balance.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  // Never "real account" in Telegram (the Boss, 2026-11-28): just the balance.
  return `💰 Balance: $${text.replace(/\.00$/, "")}`;
}

/**
 * The results post's line for the real MT5 account (the Boss's choice, 2026-11-28: the group shows
 * the real account instead of the demo once it's trading). Null when MetaApi isn't linked or
 * auto-trading is off, so the demo line stays. Never throws.
 */
export async function realAccountLine(admin: Admin): Promise<string | null> {
  const b = await realBalance(admin);
  return b == null ? null : realBalanceLine(b);
}

/**
 * The balance floor (the Boss, 2026-12-10: "Stop trading all bots when account balance hits under 20usd or gbp
 * depending on native currency"): under BALANCE_FLOOR in the account's own currency no bot opens a trade, waiting
 * limits are cancelled, and OG B0T tells the Boss once. Open trades keep their stop and take profit.
 */
export const BALANCE_FLOOR = 20;
const FLOOR_ALERT_KEY = "mt5.floor.alerted";
export const belowFloor = (balance: number | null | undefined) =>
  typeof balance === "number" && Number.isFinite(balance) && balance > 0 && balance < BALANCE_FLOOR;
/** At most one floor message this often, whichever way it goes (no more ping-pong). */
const FLOOR_ALERT_GAP_MS = 30 * 60_000;

/** Tells the Boss once when the account drops under the floor, and once when it's back above. Never throws. */
async function floorAlert(admin: Admin, balance: number): Promise<void> {
  try {
    const under = belowFloor(balance);
    const { data: prev } = await admin
      .from("site_content")
      .select("value, updated_at")
      .eq("key", FLOOR_ALERT_KEY)
      .maybeSingle();
    const was = (prev as { value?: string } | null)?.value === "under";
    if (under === was) return;
    const at = new Date().toISOString();
    await admin
      .from("site_content")
      .upsert(
        { key: FLOOR_ALERT_KEY, value: under ? "under" : "ok", updated_at: at },
        { onConflict: "key" },
      );
    const lastAt = Date.parse(String((prev as { updated_at?: string } | null)?.updated_at ?? ""));
    if (Number.isFinite(lastAt) && Date.now() - lastAt < FLOOR_ALERT_GAP_MS) return;
    const { data: roles } = await admin
      .from("user_roles")
      .select("user_id")
      .in("role", ["boss", "admin"]);
    const ids = [...new Set(((roles ?? []) as { user_id: string }[]).map((r) => r.user_id))];
    if (!ids.length) return;
    const { data: profiles } = await admin
      .from("profiles")
      .select("telegram_chat_id")
      .in("id", ids);
    const chats = [
      ...new Set(
        ((profiles ?? []) as { telegram_chat_id: number | null }[])
          .map((p) => p.telegram_chat_id)
          .filter(Boolean),
      ),
    ];
    const { telegramApi } = await import("./telegram-api.server");
    const text = under
      ? `<b>🛑 Trading stopped: balance ${balance.toFixed(2)}</b>\nYour account is under ${BALANCE_FLOOR}, so no bot opens new trades and waiting orders are cancelled. Open trades keep their stop loss and take profit.\nIt starts again by itself once the balance is ${BALANCE_FLOOR} or more.`
      : `<b>🟢 Trading back on: balance ${balance.toFixed(2)}</b>\nYour account is ${BALANCE_FLOOR} or more again, so the bots can open trades.`;
    for (const chat_id of chats)
      await telegramApi("sendMessage", { chat_id, text, parse_mode: "HTML" }).catch(() => null);
  } catch {
    /* never block trading on the message */
  }
}

/** The last balance MetaApi gave, so a slow answer never shows the practice balance instead. */
const LAST_BALANCE_KEY = "mt5.balance.last";
const LAST_BALANCE_MAX_MS = 24 * 3600_000;

/**
 * The balance line for the signals group (the Boss, 2026-12-06: Telegram showed 528, the practice balance,
 * while his account held 1,058.66). With an account linked it's always the account's: live from MetaApi,
 * else the last balance it gave in the past day with its time, else no balance line at all. Never the
 * practice balance. `linked` false: no account is linked, so the practice balance may be shown. Never throws.
 */
export async function accountBalanceLine(
  admin: Admin,
): Promise<{ linked: boolean; line: string | null }> {
  try {
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return { linked: false, line: null };
    const live = await realBalance(admin);
    if (live != null) {
      const at = new Date().toISOString();
      await admin
        .from("site_content")
        .upsert(
          { key: LAST_BALANCE_KEY, value: JSON.stringify({ balance: live, at }), updated_at: at },
          { onConflict: "key" },
        )
        .then(
          () => undefined,
          () => undefined,
        );
      return { linked: true, line: realBalanceLine(live) };
    }
    const last = await setting(admin, LAST_BALANCE_KEY);
    const v = last ? (JSON.parse(last) as { balance?: number; at?: string }) : null;
    const when = Date.parse(String(v?.at ?? ""));
    if (
      typeof v?.balance === "number" &&
      Number.isFinite(v.balance) &&
      Date.now() - when < LAST_BALANCE_MAX_MS
    ) {
      const time = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(when));
      return { linked: true, line: `${realBalanceLine(v.balance)} (at ${time})` };
    }
    return { linked: true, line: null };
  } catch {
    return { linked: true, line: null };
  }
}

/**
 * The connected real account's balance in dollars, or null when no account is connected or MetaApi
 * can't say. Connecting the account is what counts (the Boss, 2026-11-28): auto-trading needn't be on.
 * Never throws.
 */
export async function realBalance(admin: Admin): Promise<number | null> {
  try {
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return null;
    const r = await metaApi<AccountInfo>("/account-information", { timeoutMs: 8_000 });
    const b = r.ok ? r.data?.balance : undefined;
    // 0 means MetaApi had no answer from the broker yet, not an empty account: it read 0.00 while the account
    // held 151.17 and set off the balance floor's alarms (the Boss, 2026-12-10: "Not true. False alarms").
    return typeof b === "number" && Number.isFinite(b) && b > 0 ? b : null;
  } catch {
    return null;
  }
}

/* ── Settings ─────────────────────────────────────────────────────────── */

async function setting(admin: Admin, key: string): Promise<string | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  return (data as { value?: string } | null)?.value ?? null;
}

export async function autotradeOn(admin: Admin): Promise<boolean> {
  return (await setting(admin, AUTOTRADE_KEY)) === "on";
}

export async function copyLink(admin: Admin): Promise<string | null> {
  const v = await setting(admin, COPY_LINK_KEY);
  return v && /^https:\/\//.test(v) ? v : null;
}

export function brokerSymbol(market: string): string {
  // Vantage's own name when it differs (US30 is DJ30.r, natural gas NG-Cr); an MT5_SYMBOL_ override wins.
  return (process.env[`MT5_SYMBOL_${market}`] || BROKER_SYMBOLS[market] || market).trim();
}

/* ── Placing a trade ──────────────────────────────────────────────────── */

const round = (n: number, dp: number) => Number(n.toFixed(Math.max(0, Math.min(8, dp))));

/**
 * The signal's stop moved (the profit lock or an older breakeven fired, a
 * runner banked its first third, or the trail stepped up): the matching open
 * MT5 position's hidden stop moves to `level` (the profit lock's stop; the
 * entry when not given). Only our record changes, the broker never sees a
 * stop; guardHiddenStops closes at market there. Says what happened.
 */
export async function moveStopToEntry(
  admin: Admin,
  signal: {
    market: string;
    label: string;
    direction: "BUY" | "SELL";
    entry: number;
    stop: number;
    tp1: number;
    tp2: number;
    tp3: number;
    pip: number | null;
    decimals: number;
  },
  level?: number,
): Promise<string> {
  // 🎯 Aim low manages the Boss's stops and take profits itself (runDollarLadder).
  if (await aimLowOn(admin)) return "skipped: aim low";
  if (!metaApiConfigured()) return "skipped: MetaApi not set up";
  const { setupKey } = await import("./signal-results.server");
  const key = setupKey({ id: "", ...signal });
  const { data } = await admin
    .from(MT5_TABLE)
    .select("id, ticket, status, take_profit, stop_loss, entry")
    .eq("setup_key", key)
    .eq("status", "open")
    .maybeSingle();
  const t = data as Pick<Mt5Trade, "id" | "ticket" | "take_profit" | "stop_loss" | "entry"> | null;
  if (!t?.ticket) return "no open position";
  const entry = round(
    Number.isFinite(level) ? Number(level) : Number(signal.entry),
    signal.decimals,
  );
  if (Number(t.stop_loss) === entry) return "already there";
  await admin
    .from(MT5_TABLE)
    .update({ stop_loss: entry, updated_at: new Date().toISOString() })
    .eq("id", t.id);
  return `hidden stop moved to ${entry}`;
}

/**
 * The signal's take profit moved (tpMove in trade-signal-outcome.ts): the
 * matching open MT5 position gets the same take profit, its stop kept.
 */
export async function moveTakeProfit(
  admin: Admin,
  signal: {
    market: string;
    label: string;
    direction: "BUY" | "SELL";
    entry: number;
    stop: number;
    tp1: number;
    tp2: number;
    tp3: number;
    pip: number | null;
    decimals: number;
  },
  tp: number,
): Promise<string> {
  // 🎯 Aim low manages the Boss's stops and take profits itself (runDollarLadder).
  if (await aimLowOn(admin)) return "skipped: aim low";
  if (!metaApiConfigured()) return "skipped: MetaApi not set up";
  const { setupKey } = await import("./signal-results.server");
  const { data } = await admin
    .from(MT5_TABLE)
    .select("id, ticket, take_profit, stop_loss")
    .eq("setup_key", setupKey({ id: "", ...signal }))
    .eq("status", "open")
    .maybeSingle();
  const t = data as Pick<Mt5Trade, "id" | "ticket" | "take_profit" | "stop_loss"> | null;
  if (!t?.ticket) return "no open position";
  const level = round(tp, signal.decimals);
  if (Number(t.take_profit) === level) return "already there";
  const res = await metaApi<{ stringCode?: string; message?: string }>("/trade", {
    method: "POST",
    body: {
      actionType: "POSITION_MODIFY",
      positionId: t.ticket,
      // Only the take profit lives at Vantage; the stop stays the bot's.
      takeProfit: level,
    },
  });
  const ok = res.ok && DONE.has(res.data?.stringCode ?? "");
  if (ok)
    await admin
      .from(MT5_TABLE)
      .update({ take_profit: level, updated_at: new Date().toISOString() })
      .eq("id", t.id);
  return ok ? `take profit moved to ${level}` : `failed: ${res.data?.message ?? res.status}`;
}

/**
 * The trailing stop and the take profit that follows it (the Boss, 2026-12-01: "I want sl to start trailing
 * when price hits 50% between entry n tp1" and "I want tp to keep moving up as sl follows"): both move at
 * Vantage in one change, and the bot's own stop with them. Skipped while neither has moved `minStep` since
 * the last change (MetaApi's rate limit). Never throws.
 */
export async function trailAtBroker(
  admin: Admin,
  signal: Parameters<typeof moveTakeProfit>[1],
  stop: number,
  tp: number,
  minStep: number,
): Promise<string> {
  // 🎯 Aim low manages the Boss's stops and take profits itself (runDollarLadder).
  if (await aimLowOn(admin)) return "skipped: aim low";
  try {
    if (!metaApiConfigured()) return "skipped: MetaApi not set up";
    const { setupKey } = await import("./signal-results.server");
    const { data } = await admin
      .from(MT5_TABLE)
      .select("id, ticket, take_profit, stop_loss")
      .eq("setup_key", setupKey({ id: "", ...signal }))
      .eq("status", "open")
      .maybeSingle();
    const t = data as Pick<Mt5Trade, "id" | "ticket" | "take_profit" | "stop_loss"> | null;
    if (!t?.ticket) return "no open position";
    const sl = round(stop, signal.decimals);
    const tpAt = round(tp, signal.decimals);
    const moved = (a: number, b: unknown) =>
      !Number.isFinite(Number(b)) || Math.abs(a - Number(b)) > minStep;
    if (!moved(sl, t.stop_loss) && !moved(tpAt, t.take_profit)) return "not far enough yet";
    const res = await metaApi<{ stringCode?: string; message?: string }>("/trade", {
      method: "POST",
      body: { actionType: "POSITION_MODIFY", positionId: t.ticket, stopLoss: sl, takeProfit: tpAt },
    });
    const ok = res.ok && DONE.has(res.data?.stringCode ?? "");
    // The bot's own stop follows either way (it closes at market if Vantage refused the change).
    await admin
      .from(MT5_TABLE)
      .update({
        stop_loss: sl,
        ...(ok ? { take_profit: tpAt } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", t.id);
    return ok ? `stop ${sl}, take profit ${tpAt}` : `failed: ${res.data?.message ?? res.status}`;
  } catch {
    return "failed";
  }
}

/**
 * MetaApi's clientId: it "must follow `${strategyId}_${positionId}_${orderId}`
 * format" (alphanumeric parts, and with the comment at most 30 characters).
 * A plain tag without the underscores was refused with "Validation failed"
 * (the Boss's first real order, 2026-11-28). Pure.
 */
export function clientIdFor(tag: string): string {
  const id = tag.replace(/[^A-Za-z0-9]/g, "").slice(-10) || "0";
  return `OG_${id}_1`;
}

/** The growth ladder's starting balance: saved the first time a balance is seen. */
export const GROWTH_START_KEY = "mt5.growthStart";
async function growthStart(admin: Admin, balance: number | null): Promise<number | null> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", GROWTH_START_KEY)
      .maybeSingle();
    const saved = Number((data as { value?: string } | null)?.value);
    if (Number.isFinite(saved) && saved > 0) return saved;
    if (balance == null || !(balance > 0)) return null;
    await admin
      .from("site_content")
      .upsert(
        { key: GROWTH_START_KEY, value: String(balance), updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    return balance;
  } catch {
    return null;
  }
}

/** The MetaApi trade request for a signal (pure, so it can be tested). */
export function tradeRequest(
  plan: SignalPlan,
  symbol: string,
  ticketTag: string,
  now = Date.now(),
  volume: number = AUTOTRADE_LOT,
) {
  const buy = plan.direction === "BUY";
  // A pending order waits only as long as the signal's learned fill window.
  const fillWithin = Number(plan.feeds?.fillWithin);
  const expires =
    fillWithin > 0
      ? new Date(Math.min(Date.parse(plan.expiresAt), now + fillWithin * 60_000)).toISOString()
      : plan.expiresAt;
  const dp = plan.decimals;
  const actionType =
    plan.entryType === "market"
      ? buy
        ? "ORDER_TYPE_BUY"
        : "ORDER_TYPE_SELL"
      : plan.entryType === "limit"
        ? buy
          ? "ORDER_TYPE_BUY_LIMIT"
          : "ORDER_TYPE_SELL_LIMIT"
        : buy
          ? "ORDER_TYPE_BUY_STOP"
          : "ORDER_TYPE_SELL_STOP";
  return {
    actionType,
    symbol,
    volume,
    // No stop loss at Vantage: the bot holds it (guardHiddenStops).
    // Quick Scalp: the first target, the one a win is counted on.
    takeProfit: round(plan.targets[0], dp),
    ...(plan.entryType === "market"
      ? {}
      : {
          openPrice: round(plan.entry, dp),
          expiration: { type: "ORDER_TIME_SPECIFIED", time: expires },
        }),
    comment: "OG B0T",
    clientId: clientIdFor(ticketTag),
  };
}

type TradeReply = {
  numericCode?: number;
  stringCode?: string;
  message?: string;
  orderId?: string;
  positionId?: string;
};

const DONE = new Set(["TRADE_RETCODE_DONE", "TRADE_RETCODE_PLACED", "TRADE_RETCODE_DONE_PARTIAL"]);

/**
 * Called when the scanner has just posted an alert: places the Boss's trade
 * for it, once per setup. Never throws.
 */
/** site_content key for the Boss's account risk setting (10, 25 or 50, percent of the balance). */
export const RISK_KEY = "mt5.riskPct";

/** The Boss's account risk setting. 10% when nothing is set. Never throws. */
export async function riskSetting(admin: Admin): Promise<risk.RiskPct> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", RISK_KEY)
      .maybeSingle();
    return risk.riskPctOf((data as { value?: unknown } | null)?.value);
  } catch {
    return risk.DEFAULT_RISK_PCT;
  }
}

/** Each market's current spread in price, from the broker's recorded spreads. Missing means unknown. Never throws. */
export async function currentSpreads(admin: Admin): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  try {
    const bq = await import("./broker-quotes.server");
    // The small "now" copy (3 KB), not the full 220 KB model (2026-12-06).
    const model = await bq.spreadNow(admin);
    const now = Date.now();
    for (const m of Object.keys(risk.CONTRACT_SIZE)) {
      const v = bq.latestSpread(model, m, now) ?? bq.typicalSpread(model, m, now);
      if (v != null && v > 0) out[m] = v;
    }
  } catch {
    // no spreads recorded: the caller skips the trade
  }
  return out;
}

/** The max-trades setting from the Boss's card (copy.settings maxOpen, up to 20). Never throws (6 on error). */
export async function maxTradesNow(admin: Admin): Promise<number> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings, copierMaxOpen } = await import("./copy-feed");
    return copierMaxOpen(copySettings((data as { value?: string } | null)?.value));
  } catch {
    return 6;
  }
}

/**
 * Whether the flood rules are on: HFT has them built in (the Boss, 2026-12-01: "only display hft mode
 * which has build in flood rule"). The old flood switch no longer counts (it has no button now). Never throws.
 */
let aimLowCache: { at: number; on: boolean; target: number } | null = null;
/** Aim low (the Boss's switch on the copy card, 2026-12-02) and its target in dollars, cached ten seconds. */
export async function aimLowSettings(admin: Admin): Promise<{ on: boolean; target: number }> {
  if (aimLowCache && Date.now() - aimLowCache.at < 10_000) return aimLowCache;
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings } = await import("./copy-feed");
    const { aimTargetOf } = await import("./dollar-ladder");
    const cs = copySettings((data as { value?: string } | null)?.value);
    aimLowCache = { at: Date.now(), on: cs.aimLow === true, target: aimTargetOf(cs.aimLowUsd) };
    return aimLowCache;
  } catch {
    return aimLowCache ?? { on: false, target: 5 };
  }
}
export async function aimLowOn(admin: Admin): Promise<boolean> {
  return (await aimLowSettings(admin)).on;
}

/**
 * 🎯 Aim low on the Boss's open trades (dollar-ladder.ts), every watch pass: from half the target the stop
 * trails close behind and the take profit runs a whole target ahead (the chase). Both at Vantage, in one change.
 * Returns how many of the Boss's trades are open (0 when the switch is off). Never throws.
 */
export async function runDollarLadder(admin: Admin): Promise<number> {
  try {
    if (!(await aimLowOn(admin))) return 0;
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return 0;
    // Waiting limit orders follow the Telegram target too (the Boss, 2026-12-02: "tighten the tp").
    await alignPendingTps(admin, (await aimLowSettings(admin)).target).catch(() => undefined);
    const { data } = await admin
      .from(MT5_TABLE)
      .select("id, market, direction, ticket, stop_loss, take_profit, entry, label")
      .eq("status", "open")
      .limit(50);
    const trades = ((data ?? []) as Mt5Trade[]).filter((t) => t.ticket && t.label !== TEST_LABEL);
    if (!trades.length) return 0;
    const r = await metaApi<
      {
        id?: string;
        type?: string;
        openPrice?: number;
        volume?: number;
        profit?: number;
        stopLoss?: number;
        takeProfit?: number;
        symbol?: string;
      }[]
    >("/positions");
    if (!r.ok || !Array.isArray(r.data)) return trades.length;
    const byId = new Map(r.data.map((p) => [String(p.id), p]));
    const mids = await usdRateMids(trades.map((t) => t.market));
    const { dollarLadder, tpForTarget } = await import("./dollar-ladder");
    for (const t of trades) {
      const p = byId.get(String(t.ticket));
      if (!p) continue;
      const contract = risk.CONTRACT_SIZE[t.market];
      const entry = Number(p.openPrice);
      const q = risk.quoteToUsd(t.market, entry, mids);
      if (!contract || !(q > 0) || !(entry > 0)) continue;
      const direction = /SELL/i.test(String(p.type)) ? "SELL" : "BUY";
      const target = (await aimLowSettings(admin)).target;
      const ladder = dollarLadder({
        direction,
        entry,
        perDollarMove: Number(p.volume) * contract * q,
        profit: Number(p.profit),
        stop: Number(p.stopLoss ?? t.stop_loss),
        tp: Number(p.takeProfit ?? t.take_profit),
        target,
      });
      // Before it trails, the take profit sits at the Telegram target (a trade placed under an older
      // target is brought to the current one; the Boss, 2026-12-02: "tighten the tp").
      const toTarget = tpForTarget({
        direction,
        entry,
        perDollarMove: Number(p.volume) * contract * q,
        tp: Number(p.takeProfit ?? t.take_profit),
        target,
        profit: Number(p.profit),
        stop: Number(p.stopLoss ?? t.stop_loss),
      });
      const move =
        ladder?.tp != null || toTarget == null
          ? ladder
          : { stop: ladder?.stop ?? null, tp: toTarget };
      if (!move) continue;
      const dp = Math.max(0, String(entry).split(".")[1]?.length ?? 2);
      const sl = move.stop != null ? round(move.stop, Math.max(dp, 2)) : undefined;
      const tp = move.tp != null ? round(move.tp, Math.max(dp, 2)) : undefined;
      const res = await metaApi<TradeReply>("/trade", {
        method: "POST",
        body: {
          actionType: "POSITION_MODIFY",
          positionId: String(t.ticket),
          stopLoss: sl ?? Number(p.stopLoss ?? t.stop_loss),
          takeProfit: tp ?? Number(p.takeProfit ?? t.take_profit),
        },
      });
      if (res.ok && DONE.has(res.data?.stringCode ?? ""))
        await admin
          .from(MT5_TABLE)
          .update({
            ...(sl != null ? { stop_loss: sl } : {}),
            ...(tp != null ? { take_profit: tp } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", t.id);
    }
    return trades.length;
  } catch (e) {
    console.warn("[aim-low] ladder failed", (e as Error).message);
    return 0;
  }
}

/**
 * The Boss's waiting limit orders: each one's take profit at the Telegram target on its own lot, the spread
 * included as at placement (dollar-ladder.ts tpForTarget). An order placed under an older target is brought
 * to the current one. Never throws.
 */
let pendingTpsAt = 0;
async function alignPendingTps(admin: Admin, target: number): Promise<void> {
  // Once a minute is plenty for orders that are only waiting (MetaApi's rate limit).
  if (Date.now() - pendingTpsAt < 55_000) return;
  pendingTpsAt = Date.now();
  const { data } = await admin
    .from(MT5_TABLE)
    .select("id, market, ticket, label")
    .eq("status", "pending")
    .limit(100);
  const rows = (
    (data ?? []) as { id: string; market: string; ticket: string | null; label: string }[]
  ).filter((t) => t.ticket && t.label !== TEST_LABEL);
  if (!rows.length) return;
  const r = await metaApi<
    {
      id?: string;
      type?: string;
      openPrice?: number;
      volume?: number;
      currentVolume?: number;
      stopLoss?: number;
      takeProfit?: number;
    }[]
  >("/orders");
  if (!r.ok || !Array.isArray(r.data)) return;
  const byId = new Map(r.data.map((o) => [String(o.id), o]));
  const spreads = await currentSpreads(admin);
  const mids = await usdRateMids(rows.map((t) => t.market));
  const { tpForTarget } = await import("./dollar-ladder");
  for (const t of rows) {
    const o = byId.get(String(t.ticket));
    if (!o) continue;
    const entry = Number(o.openPrice);
    const contract = risk.CONTRACT_SIZE[t.market];
    const q = risk.quoteToUsd(t.market, entry, mids);
    const volume = Number(o.currentVolume ?? o.volume);
    if (!contract || !(q > 0) || !(entry > 0) || !(volume > 0)) continue;
    const direction = /SELL/i.test(String(o.type)) ? "SELL" : "BUY";
    const want = tpForTarget({
      direction,
      entry,
      perDollarMove: volume * contract * q,
      tp: Number(o.takeProfit),
      target,
      spread: spreads[t.market] ?? 0,
    });
    if (want == null) continue;
    const dp = Math.max(0, String(entry).split(".")[1]?.length ?? 2);
    const tp = round(want, Math.max(dp, 2));
    const res = await metaApi<TradeReply>("/trade", {
      method: "POST",
      body: {
        actionType: "ORDER_MODIFY",
        orderId: String(t.ticket),
        openPrice: entry,
        stopLoss: Number(o.stopLoss),
        takeProfit: tp,
      },
    });
    if (res.ok && DONE.has(res.data?.stringCode ?? ""))
      await admin
        .from(MT5_TABLE)
        .update({ take_profit: tp, updated_at: new Date().toISOString() })
        .eq("id", t.id);
  }
}

/** The least profit, in dollars, a trade is banked at by the 10-minute sweep (the Boss, 2026-12-02). */
export const BANK_MIN_USD = 1;
export const BANK_EVERY_MS = 10 * 60_000;
const BANK_KEY = "mt5.bank10.lastRun";

/**
 * Which open positions the sweep banks: $1 or more in profit for each 0.01 lot (test trades left alone, and
 * trades whose stop already locks profit, which the trailing stop closes instead). The
 * Boss set $1 when trades were 0.01 lot; at 0.05 lot $1 was a fifth of the move and cut every winner short while
 * losers ran to their stops (2026-12-03). Pure.
 */
export function positionsToBank(
  positions: {
    id?: unknown;
    profit?: unknown;
    volume?: unknown;
    type?: unknown;
    openPrice?: unknown;
    stopLoss?: unknown;
  }[],
  ours: Set<string>,
): string[] {
  return positions
    .filter((p) => {
      // A trade whose stop already locks profit is being chased (Aim low, 2026-12-03): its stop banks it.
      const side = /SELL/i.test(String(p.type)) ? -1 : 1;
      const sl = Number(p.stopLoss);
      const open = Number(p.openPrice);
      if (sl > 0 && open > 0 && (sl - open) * side > 0) return false;
      const v = Number(p.volume);
      const per = Number.isFinite(v) && v > 0.01 ? v / 0.01 : 1;
      return ours.has(String(p.id)) && Number(p.profit) >= BANK_MIN_USD * per;
    })
    .map((p) => String(p.id));
}

/**
 * Every 10 minutes (the Boss, 2026-12-02: "check every 10 mins, close all trades which are in profit by 1usd or
 * above"): the Boss's open trades $1 or more in profit close at market. Switch 💵 on the copy card (on unless
 * turned off). The copy bot announces each close as usual. Returns how many closed. Never throws.
 */
export async function bankProfitsSweep(admin: Admin, now = Date.now()): Promise<number> {
  try {
    const { data: csRow } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings } = await import("./copy-feed");
    if (copySettings((csRow as { value?: string } | null)?.value).bank10 === false) return 0;
    const { data: last } = await admin
      .from("site_content")
      .select("value")
      .eq("key", BANK_KEY)
      .maybeSingle();
    const lastAt = Date.parse((last as { value?: string } | null)?.value ?? "");
    if (Number.isFinite(lastAt) && now - lastAt < BANK_EVERY_MS - 30_000) return 0;
    const at = new Date(now).toISOString();
    await admin
      .from("site_content")
      .upsert({ key: BANK_KEY, value: at, updated_at: at }, { onConflict: "key" });
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return 0;
    const { data } = await admin
      .from(MT5_TABLE)
      .select("ticket, label")
      .eq("status", "open")
      .limit(100);
    const ours = new Set(
      ((data ?? []) as { ticket: string | null; label: string | null }[])
        .filter((t) => t.ticket && t.label !== TEST_LABEL)
        .map((t) => String(t.ticket)),
    );
    if (!ours.size) return 0;
    const r = await metaApi<
      {
        id?: string;
        profit?: number;
        volume?: number;
        type?: string;
        openPrice?: number;
        stopLoss?: number;
      }[]
    >("/positions");
    if (!r.ok || !Array.isArray(r.data)) return 0;
    let closed = 0;
    for (const id of positionsToBank(r.data, ours)) {
      const res = await metaApi<TradeReply>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_CLOSE_ID", positionId: id },
      });
      if (res.ok && DONE.has(res.data?.stringCode ?? "")) closed++;
    }
    return closed;
  } catch (e) {
    console.warn("[bank-10m] sweep failed", (e as Error).message);
    return 0;
  }
}

/** 🤖 EA MODE on the copy card (ea-mode.ts), read at most every 10 seconds. Never throws. */
export async function eaModeOn(admin: Admin): Promise<boolean> {
  try {
    const { cached } = await import("./server-cache");
    return await cached("ea-mode-on", 10_000, async () => {
      const { data } = await admin
        .from("site_content")
        .select("value")
        .eq("key", "copy.settings")
        .maybeSingle();
      const { copySettings } = await import("./copy-feed");
      return copySettings((data as { value?: string } | null)?.value).eaMode === true;
    });
  } catch {
    return false;
  }
}

export async function floodOn(admin: Admin): Promise<boolean> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings } = await import("./copy-feed");
    const s = copySettings((data as { value?: string } | null)?.value);
    return s.hft === true;
  } catch {
    return false;
  }
}

/** Trades open or pending on the Boss's account right now. Never throws (counts as at the cap on error). */
export async function openCount(
  admin: Admin,
  statuses: string[] = ["open", "pending"],
): Promise<number> {
  try {
    const { data, error } = await admin.from(MT5_TABLE).select("id").in("status", statuses);
    if (error) return Number.POSITIVE_INFINITY;
    return (data ?? []).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/** Trades open or pending in one market. Never throws (counts as at the cap on error). */
export async function openCountIn(
  admin: Admin,
  market: string,
  statuses: string[] = ["open", "pending"],
): Promise<number> {
  try {
    const { data, error } = await admin
      .from(MT5_TABLE)
      .select("id")
      .in("status", statuses)
      .eq("market", market);
    if (error) return Number.POSITIVE_INFINITY;
    return (data ?? []).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/**
 * Vantage's mid prices of the pairs that turn these markets' profit currencies into dollars
 * (risk.USD_RATE_PAIR), for risk.quoteToUsd. Only the ones needed are read. Never throws.
 */
export async function usdRateMids(markets: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const pairs = new Set<string>();
  for (const m of markets) {
    const q = risk.quoteCurrency(m);
    if (q === "USD" || /^USD[A-Z]{3}$/.test(m)) continue;
    const via = risk.USD_RATE_PAIR[q];
    if (via) pairs.add(via.pair);
  }
  if (!pairs.size) return out;
  const { brokerQuote } = await import("./broker-quotes.server");
  await Promise.all(
    [...pairs].map(async (p) => {
      const q = await brokerQuote(p).catch(() => null);
      if (q && q.mid > 0) out[p] = q.mid;
    }),
  );
  return out;
}

/** Dollars at risk on the trades already open or pending. Never throws. */
export async function openRiskUsd(admin: Admin, spreads: Record<string, number>): Promise<number> {
  try {
    const { data } = await admin
      .from(MT5_TABLE)
      .select("market, volume, entry, stop_loss")
      .in("status", ["open", "pending"]);
    const rows = (
      (data ?? []) as { market: string; volume: number; entry: number; stop_loss: number }[]
    ).map((r) => ({
      market: r.market,
      volume: Number(r.volume),
      entry: Number(r.entry),
      stop: Number(r.stop_loss),
    }));
    return risk.openRiskOf(rows, spreads, await usdRateMids(rows.map((r) => r.market)));
  } catch {
    return 0;
  }
}

export async function placeAutoTrade(admin: Admin, plan: SignalPlan): Promise<string> {
  // Where this trade opens against the previous high and low (fib-zone.ts), saved with the order.
  let fibZoneNow: string | null = null;
  try {
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return "skipped: MetaApi not set up";
    if (plan.feeds?.bias) return "skipped: bias call";
    if (!MARKETS.includes(plan.market)) return "skipped: market";
    if ((await import("./flood-rules")).bossBenched(plan.market))
      return "skipped: the Boss benched this market (it keeps losing)";
    // 🤖 EA MODE (ea-mode.ts): while it's on only its own trades go on the account, and its trades only while it's on.
    // It runs on its own switch, not the Copy switch (members' copying stays on the Boss's Copy switch).
    const isEa = !!(plan.feeds as { ea?: boolean } | undefined)?.ea;
    // No brakes on EA trades but the balance floor (the Boss, 2026-12-11: "only brake applies when balance goes low"):
    // they skip the stacking rule and HFT's flood gates below.
    {
      const { eaAllows } = await import("./ea-mode");
      const why = eaAllows(
        await eaModeOn(admin),
        plan.feeds as Record<string, unknown> | undefined,
      );
      if (why) return `skipped: ${why}`;
    }
    // A hedge against an open trade trades at the hedge floor (the Boss, 2026-12-03: "if there is open trade
    // in any pair, look for hedge trades in opposite direction").
    const isHedge = !!(plan.feeds as { hedge?: boolean } | undefined)?.hedge;
    if (plan.confidencePct < (isHedge ? HEDGE_TRADE_MIN_CONFIDENCE : AUTOTRADE_MIN_CONFIDENCE))
      return `skipped: under ${isHedge ? HEDGE_TRADE_MIN_CONFIDENCE : AUTOTRADE_MIN_CONFIDENCE}%`;
    if (!isEa && !(await autotradeOn(admin))) return "skipped: switched off";
    // No daily brake and no day's loss limit (the Boss, 2026-12-02: "remove the brake completely, no limits").
    // No balance rule on gold (the Boss, 2026-11-30).
    // Live: the balance is read from the broker at the moment of the order (the Boss, 2026-11-30).
    const balance = await realBalance(admin);
    if (balance == null) return "skipped: balance unknown (MetaApi didn't answer)";
    await floorAlert(admin, balance);
    if (belowFloor(balance))
      return `skipped: the balance is under ${BALANCE_FLOOR}, all trading is stopped`;
    // Account risk (docs/RISK-SIZING-SPEC.md): the Boss's risk setting of the whole balance, shared by
    // every open trade, at the broker's live spread for this market.
    const spreads = await currentSpreads(admin);
    const spread = spreads[plan.market];
    if (!(spread > 0)) return "skipped: the broker's spread isn't known yet";
    const riskPct = await riskSetting(admin);
    const stopDistance = Math.abs(plan.entry - plan.stop);
    // Cross pair guards (the Boss, 2026-12-02, after ten losses in a row on the new crosses; pair-guards.ts):
    // London and New York hours only, no second trade on the same pair or the same bet on a currency, and
    // not when the spread eats more than 15% of the stop. Gold and bitcoin aren't affected.
    {
      const g = await import("./pair-guards");
      if (!g.crossSessionOpen(plan.market, Date.now()))
        return "skipped: crosses only trade in London and New York hours (07:00-22:00 UK)";
      if (g.spreadTooWide(plan.market, spread, stopDistance))
        return "skipped: the spread is more than 15% of the stop";
      const { data: openRows } = await admin
        .from(MT5_TABLE)
        .select("market, direction")
        .in("status", ["open", "pending"]);
      const clash = g.doublesUp(
        { market: plan.market, direction: plan.direction },
        (openRows ?? []) as { market: string; direction: "BUY" | "SELL" }[],
        // A hedge, or a waiting limit order on the other side of the market (both sides, 2026-12-05).
        isHedge || plan.entryType !== "market",
      );
      if (clash) return `skipped: ${clash}`;
    }
    // Only add to winners (flood-rules.ts stackBlock): no averaging down, no orders stacked at one price.
    {
      const { data: sameRows } = await admin
        .from(MT5_TABLE)
        .select("status, entry")
        .eq("market", plan.market)
        .eq("direction", plan.direction)
        .in("status", ["open", "pending"]);
      const { stackBlock } = await import("./flood-rules");
      const why = stackBlock(
        { market: plan.market, direction: plan.direction, entry: plan.entry },
        ((sameRows ?? []) as { status: string; entry: number | string }[]).map((r) => ({
          status: r.status,
          entry: Number(r.entry),
        })),
        spread,
        risk.effectiveStopDistance(stopDistance, spread, plan.market),
        // A range grid order (flood-rules.ts rangeGrid): its layers sit a tenth of the range apart.
        (plan.feeds as { gridGap?: number } | undefined)?.gridGap ?? undefined,
      );
      if (why && !isEa) return `skipped: ${why}`;
    }
    // A waiting order priced far from Vantage's own price never fills: it sits as a stray order instead
    // of trading (the Boss's 2026-12-01 screenshot: a gold buy limit hundreds of dollars under the market).
    if (plan.entryType !== "market") {
      const { brokerQuote } = await import("./broker-quotes.server");
      const q = await brokerQuote(plan.market);
      if (q && !risk.entryNearPrice(plan.entry, q.mid, stopDistance))
        return "skipped: the entry is too far from Vantage's price to fill";
    }
    // Profit paid in another currency (the crosses, yen, rand…) is turned into dollars at Vantage's own rate.
    const quoteUsd = risk.quoteToUsd(plan.market, plan.entry, await usdRateMids([plan.market]));
    if (!(quoteUsd > 0))
      return "skipped: the rate to turn this pair's profit into dollars isn't known yet";
    const sized = risk.sizeNormalLot({
      balance,
      riskPct,
      openRiskUsd: await openRiskUsd(admin, spreads),
      market: plan.market,
      stopDistance,
      spread,
      quoteUsd,
    });
    // No limits (the Boss, 2026-12-02): a used-up risk budget no longer refuses the trade; it goes in at the
    // smallest lot instead (the lot band still applies below).
    const lot0 = sized?.lot ?? risk.MIN_LOT;
    // Flood rules (HFT, the Boss, 2026-12-01): at most FLOOD_MAX_OPEN trades open, plus limit orders
    // waiting at the broker: up to 2 per pair, no total cap (strongest first; the Boss, 2026-12-02).
    const { FLOOD_MAX_OPEN } = await import("./copy-feed");
    const flood = await floodOn(admin);
    // Flood quality on every trade while HFT is on (the Boss, 2026-12-09): every order on the account counts as
    // flood then, from every strategy, so gold's London-hours rule, the spread cap and the losing-session switch
    // apply here, not only to flood fill (flood-rules.ts). The signals themselves still post as before.
    if (flood && !isEa) {
      const fq = await import("./flood-rules");
      if (!fq.floodHoursOk(plan.market))
        return "skipped: gold trades London hours only (07:00–16:00 UTC)";
      // Big news for this market: HFT and flood sit it out (flood-rules.ts floodNewsPause).
      const newsNow = await import("./trade-signal-context.server")
        .then((m) => m.economicCalendar())
        .catch(() => []);
      const paused = fq.floodNewsPause(plan.market, newsNow);
      if (paused) return `skipped: big news (${paused})`;
      const { cached } = await import("./server-cache");
      const spreadsNow = await cached("flood-gate-spreads", 30_000, () =>
        currentSpreads(admin),
      ).catch(() => ({}) as Record<string, number>);
      if (!fq.floodSpreadOk(plan.market, spreadsNow[plan.market]))
        return "skipped: the spread is wide right now";
      const rows = await cached("flood-record", 5 * 60_000, async () => {
        // Without the strategy column yet (migration 20261210140000), read without it: the market and session
        // benches still work.
        const read = (cols: string) =>
          admin
            .from(MT5_TABLE)
            .select(cols)
            .eq("flood", true)
            .eq("status", "closed")
            .gte("closed_at", new Date(Date.now() - fq.FLOOD_REC_DAYS * 86_400_000).toISOString())
            .limit(2000);
        let { data, error } = await read(fq.FLOOD_RECORD_COLS);
        if (error) ({ data, error } = await read(fq.FLOOD_RECORD_COLS_NO_FIB));
        if (error) ({ data } = await read(fq.FLOOD_RECORD_COLS_OLD));
        return (data ?? []) as import("./flood-rules").FloodResult[];
      }).catch(() => [] as import("./flood-rules").FloodResult[]);
      const { sessionOf } = await import("./market-record");
      // At most 2 entries the same way per market in 10 minutes (stop-learning.ts stackFull, 2026-12-10).
      const sl = await import("./stop-learning");
      // A trade already closed in profit doesn't count, so a banked trade can re-enter (the Boss, 2026-12-20:
      // "Even if we make pennies just re enter again if need be").
      const { data: recentWay } = await admin
        .from(MT5_TABLE)
        .select("status, profit")
        .eq("market", plan.market)
        .eq("direction", plan.direction)
        .in("status", ["open", "closed", "pending"])
        .gte("created_at", new Date(Date.now() - sl.STACK_MINUTES * 60_000).toISOString())
        .limit(50);
      const sameWay = ((recentWay ?? []) as { status: string; profit: number | null }[]).filter(
        (r) => !(r.status === "closed" && Number(r.profit) > 0),
      ).length;
      // Range grid layers are exempt: the Boss asked for loads at the range's top and bottom (2026-12-07).
      if (!(plan.feeds as { grid?: boolean } | undefined)?.grid && sl.stackFull(sameWay ?? 0))
        return "skipped: already 2 trades this way on this market in the last 10 minutes";
      // Losing markets and sessions go on the bench with a test trade every few hours (keep learning, 2026-12-10).
      const sr = await import("./strategy-records");
      const benched =
        fq.floodSessionOff(rows, plan.market, sessionOf) ||
        fq.sideBenched(rows, plan.market, plan.direction) ||
        fq.hourBenched(rows, plan.market) ||
        sr.strategyBenched(
          rows as import("./strategy-records").StrategyResult[],
          plan.market,
          sr.strategyOf(plan.feeds as Record<string, unknown>),
        );
      // Fib zones (fib-zone.ts, the Boss 2026-12-20): where this trade opens against the previous high and low of the
      // last 120 five-minute candles; a zone that keeps losing on this market goes on the bench like the rest.
      const fz = await import("./fib-zone");
      const { brokerCandles } = await import("./broker-candles.server");
      const fibBars = await cached(`fib-bars:${plan.market}`, 60_000, () =>
        brokerCandles(brokerSymbol(plan.market), "5m", fz.FIB_WINDOW + 5),
      ).catch(() => []);
      fibZoneNow =
        fz.fibZone(
          fibBars.filter((c) => c.t + 5 * 60_000 <= Date.now()),
          plan.direction,
          Number(plan.entry),
        )?.zone ?? null;
      const zoneBenched =
        fibZoneNow != null &&
        fz.fibZoneBenched(rows as import("./fib-zone").FibResult[], plan.market, fibZoneNow);
      // A strategy that just lost 4 in a row sits out 2 hours, with no test trade (flood-rules streakPaused).
      const strat = sr.strategyOf(plan.feeds as Record<string, unknown>);
      if (
        sr.strategyStreakPaused(
          rows as import("./strategy-records").StrategyResult[],
          plan.market,
          strat,
        )
      )
        return "skipped: this strategy just lost 4 in a row here (sitting out 2 hours)";
      if (benched || zoneBenched) {
        // Only a trade that really opened starts the test clock: cancelled waiting orders and refused attempts
        // used to reset it, so a benched market could go many hours without its test trade (2026-12-21).
        const { data: last } = await admin
          .from(MT5_TABLE)
          .select("opened_at")
          .eq("market", plan.market)
          .not("opened_at", "is", null)
          .order("opened_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        const at = Date.parse((last?.opened_at ?? "") as string);
        if (!fq.probationDue(Number.isFinite(at) ? at : null))
          return "skipped: this market is losing lately (on the bench, a test trade every few hours)";
      }
    }
    const waitingOrder = plan.entryType !== "market";
    let replaceOrder: { id: string; ticket: string | null } | null = null;
    if (waitingOrder) {
      const { data: pend } = await admin
        .from(MT5_TABLE)
        .select("id,ticket,market,confidence_pct,direction")
        .eq("status", "pending");
      const book = (pend ?? []) as {
        id: string;
        ticket: string | null;
        market: string;
        confidence_pct: number | null;
        direction: string | null;
      }[];
      const { limitBookChoice, limitOrdersMax } = await import("./flood-rules");
      // Ranked by each score band's real win rate, not the score itself (confidence-calibration.ts);
      // the backtest band stands in when the account has too few live trades (the Boss, 2026-12-11).
      const cal = await import("./confidence-calibration");
      const cRows = await confRows(admin);
      const btBands = await (await import("./trade-signal-tracker.server")).backtestBands();
      const btFor = (c: number | null | undefined) =>
        c != null && Number.isFinite(Number(c)) ? btBands[confidenceLabel(Number(c))] : null;
      const real = (c: number | null | undefined) =>
        Number(cal.calibratedConfidence(cRows, c, btFor(c)) ?? 0);
      const choice = limitBookChoice(
        book.map((o) => ({
          id: o.id,
          market: o.market,
          confidence: real(o.confidence_pct),
          direction: o.direction ?? undefined,
        })),
        plan.market,
        real(plan.confidencePct),
        limitOrdersMax(balance),
        plan.direction,
      );
      if (!choice.place) return `skipped: ${choice.why}`;
      if (choice.replace) replaceOrder = book.find((o) => o.id === choice.replace) ?? null;
    } else if (flood) {
      const open = await openCount(admin, ["open"]);
      if (open >= FLOOD_MAX_OPEN) return `skipped: flood mode is at ${FLOOD_MAX_OPEN} open`;
      // Diversify: at most FLOOD_PER_MARKET trades in one market at a time.
      if (!risk.floodMarketRoom(await openCountIn(admin, plan.market, ["open"]), plan.market))
        return `skipped: flood mode keeps ${risk.FLOOD_PER_MARKET} per market`;
    }
    // No HFT-learning pause (the Boss, 2026-12-02: switched off): setups that have lost money still trade.
    // The card's max trades: the Boss's account never holds more than this many open or pending.
    // Flood mode fills the account up to FLOOD_MAX_OPEN, past a lower max-trades setting (the Boss, 2026-12-01).
    const cap = flood
      ? Math.max(await maxTradesNow(admin), FLOOD_MAX_OPEN)
      : await maxTradesNow(admin);
    if (!waitingOrder && (await openCount(admin, ["open"])) >= cap)
      return `skipped: max trades (${cap}) already open`;
    // The contract size must match Vantage's own (a pair that doesn't match is never traded).
    const brokerSize = await brokerContractSize(brokerSymbol(plan.market));
    const isCore = CORE_MARKETS.includes(plan.market);
    if (!isCore && !risk.contractMatches(plan.market, brokerSize))
      return "skipped: Vantage's contract size isn't confirmed for this pair";
    if (isCore && brokerSize != null && !risk.contractMatches(plan.market, brokerSize))
      return "skipped: Vantage's contract size differs from the one the sizing uses";
    // 🎯 Aim low with a lot band picked: the Boss's own trade uses the band's lot (bigger the surer the
    // signal), so the target and the lot go together (the Boss, 2026-12-02).
    let volume = lot0;
    let banded = false;
    const aim = await aimLowSettings(admin);
    const { data: csRow } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const cf = await import("./copy-feed");
    const cs = cf.copySettings((csRow as { value?: string } | null)?.value);
    if (aim.on && cs.lotBand) {
      // Capped at 0.05 lot unless the large band is picked (the Boss, 2026-12-02: 0.1-lot losses on crosses).
      const { aimBandLot } = await import("./pair-guards");
      // The lot follows the score band's real win rate, not the score itself (confidence-calibration.ts),
      // with the backtest band standing in when there are too few live trades (the Boss, 2026-12-11).
      const cc = await import("./confidence-calibration");
      const cRows = await confRows(admin);
      const btBands = await (await import("./trade-signal-tracker.server")).backtestBands();
      const btBand = Number.isFinite(plan.confidencePct)
        ? btBands[confidenceLabel(plan.confidencePct)]
        : null;
      volume = aimBandLot(
        cf.lotForBand(cs.lotBand, cc.calibratedConfidence(cRows, plan.confidencePct, btBand)),
        cs.lotBand,
      );
      banded = true;
    } else if (cs.lotBand) {
      // Every trade stays inside the lot range picked on the card (the Boss, 2026-12-03: "let HFT respect
      // the lot size selection range"): the risk-sized lot, raised to its bottom or cut to its top.
      volume = cf.lotInBand(cs.lotBand, volume);
      banded = true;
    }
    // The lot inside the range follows how this market and side has really been doing (trade-learning.ts,
    // the Boss, 2026-12-04: "learn from my data"): a side losing money trades the range's bottom lot.
    if (banded && cs.lotBand) {
      const learn = await import("./trade-learning");
      const { data: past } = await admin
        .from(MT5_TABLE)
        .select("profit")
        .eq("market", plan.market)
        .eq("direction", plan.direction)
        .eq("status", "closed")
        .not("profit", "is", null)
        .order("closed_at", { ascending: false })
        .limit(learn.LEARN_WINDOW);
      const share = learn.learnedLotShare(
        ((past ?? []) as { profit: number | string }[]).map((r) => Number(r.profit)),
      );
      if (share != null) {
        const [lo, hi] = cf.LOT_BANDS[cs.lotBand];
        volume = Math.min(volume, learn.learnedLotCap(lo, hi, share));
      }
    }
    // A flood trade on a ranging chart (the Boss, 2026-12-07): take profit $2 per 0.01 lot after the spread and
    // a stop about as far (flood-rules.ts rangeFloodStop), not the chart's wide stop.
    const feedsF = plan.feeds as { flood?: boolean; range?: boolean } | undefined;
    const fr = await import("./flood-rules");
    let rangeTp: number | null = null;
    let rangeStop: number | null = null;
    const gridOrder = !!(plan.feeds as { grid?: boolean } | undefined)?.grid;
    if (gridOrder) {
      // A range grid order keeps the range's own stop and take profit (sized from the range's height).
      rangeTp = plan.targets[0];
      rangeStop = stopDistance;
    } else if (feedsF?.flood && feedsF.range) {
      const at = risk.priceForUsdProfit({
        entry: plan.entry,
        direction: plan.direction,
        usd: fr.rangeFloodUsd(0.01),
        lot: 0.01,
        market: plan.market,
        spread,
        quoteUsd,
      });
      // The range's size when known (the Boss, 2026-12-07: "the range changes"): the take profit goes GRID_TP of
      // the range's height when that's further than the $2-per-0.01-lot move.
      const h = Number((plan.feeds as { rangeHeight?: number } | undefined)?.rangeHeight);
      const move = Math.max(Math.abs(at - plan.entry), h > 0 ? fr.GRID_TP * h : 0);
      const sideT = plan.direction === "BUY" ? 1 : -1;
      rangeStop = fr.rangeFloodStop(move, spread);
      if (rangeStop != null) rangeTp = plan.entry + sideT * move;
      if (rangeStop == null)
        return "skipped: the spread is too big for a ranging flood's $2 target";
    }
    const eff0 = risk.effectiveStopDistance(rangeStop ?? stopDistance, spread, plan.market);
    // Each market's learned minimum stop (stop-learning.ts, the Boss, 2026-12-10: "improve the win rate"): stops
    // too close to the spread kept getting knocked out, so a market widens its own minimum from its results, and
    // the lot is cut to keep the same dollars at risk.
    const { cached: cachedS } = await import("./server-cache");
    const stopRows = await cachedS("stop-learn", 30 * 60_000, async () => {
      const { data } = await admin
        .from(MT5_TABLE)
        .select("market, profit, entry, stop_loss, spread_at_entry")
        .eq("status", "closed")
        .gt("spread_at_entry", 0)
        .gte("closed_at", new Date(Date.now() - 14 * 86_400_000).toISOString())
        .limit(3000);
      return (
        (data ?? []) as {
          market: string;
          profit: number | null;
          entry: number;
          stop_loss: number;
          spread_at_entry: number;
        }[]
      ).map((r) => ({
        market: r.market,
        profit: r.profit,
        stopSpreads: Math.abs(Number(r.entry) - Number(r.stop_loss)) / Number(r.spread_at_entry),
      }));
    }).catch(() => [] as import("./stop-learning").StopResult[]);
    const { learnedMinStopSpreads } = await import("./stop-learning");
    const learnedMin = learnedMinStopSpreads(stopRows, plan.market);
    // EA MODE keeps its own 1.2 ATR stop (its rules size the trade on it).
    const eff =
      !isEa && learnedMin != null && spread > 0 ? Math.max(eff0, learnedMin * spread) : eff0;
    if (!banded && eff > eff0) volume = risk.lotForWiderStop(volume, eff0, eff);
    // Gold's wider minimum stop (5 spreads, was 4) keeps the same dollars at risk: a lot from the band,
    // picked for the 4-spread stop, is cut to match (the risk-sized lot is already sized on the wider stop).
    if (banded)
      volume = risk.lotForWiderStop(
        volume,
        Math.max(stopDistance, risk.MIN_STOP_SPREADS * spread),
        eff,
      );
    volume = risk.cappedLot(plan.market, volume);
    const stopLevel = plan.direction === "BUY" ? plan.entry - eff : plan.entry + eff;
    const { setupKey } = await import("./signal-results.server");
    const key = setupKey({
      id: "",
      market: plan.market,
      label: plan.label,
      direction: plan.direction,
      entry: plan.entry,
      stop: plan.stop,
      tp1: plan.targets[0],
      tp2: plan.targets[1],
      tp3: plan.targets[2],
      pip: plan.pip,
      decimals: plan.decimals,
    });
    const symbol = brokerSymbol(plan.market);
    const base = tradeRequest(plan, symbol, `ogb${Date.now().toString(36)}`, Date.now(), volume);
    // Sent to Vantage with the stop and the first take profit (the Boss's rule, 2026-11-30): the trade
    // keeps both if the bot disconnects. TP1 is a dollar profit after the spread on this lot.
    const tp1 = risk.priceForUsdProfit({
      entry: plan.entry,
      direction: plan.direction,
      // A flood trade takes the quick scalp's few dollars (flood-rules.ts); the rest, the risk setting's TP1.
      // 🎯 Aim low on: every trade aims for $5 (dollar-ladder.ts).
      usd: (await aimLowOn(admin))
        ? (await aimLowSettings(admin)).target
        : (plan.feeds as { flood?: boolean } | undefined)?.flood
          ? (await import("./flood-rules")).FLOOD_TP_USD
          : risk.tp1Usd(riskPct),
      lot: volume,
      market: plan.market,
      spread,
      quoteUsd,
    });
    // Never aim for less than the trade risks (the Boss, 2026-12-03: "lost a lot on these bad trades"; gold
    // buys took $12 wins against $20-50 stops once the lot range made lots 5x bigger).
    // Bitcoin flood aims for its own first target when that's closer than the dollar aim (the Boss, 2026-12-07:
    // "tighter trade entries and TP"; flood-rules.ts BTC_FLOOD), still never closer than the stop.
    const t1 = plan.targets[0];
    const { closerTp } = fr;
    const tpPrice = risk.tpAtLeastStop({
      entry: plan.entry,
      direction: plan.direction,
      tp: isEa
        ? t1
        : rangeTp != null
          ? rangeTp
          : (plan.feeds as { flood?: boolean } | undefined)?.flood && plan.market.startsWith("BTC")
            ? closerTp(plan.entry, plan.direction, tp1, t1)
            : tp1,
      stopDistance: eff,
    });
    const request = {
      ...base,
      takeProfit: round(tpPrice, plan.decimals),
      stopLoss: round(stopLevel, plan.decimals),
    };
    // A stronger limit order takes the weaker one's place in the book: the weaker one is cancelled first.
    if (replaceOrder) {
      if (replaceOrder.ticket) {
        const c = await metaApi<TradeReply>("/trade", {
          method: "POST",
          body: { actionType: "ORDER_CANCEL", orderId: replaceOrder.ticket },
        });
        if (!c.ok || !DONE.has(c.data?.stringCode ?? ""))
          return "skipped: couldn't cancel the weaker limit order";
      }
      const iso = new Date().toISOString();
      await admin
        .from(MT5_TABLE)
        .update({
          status: "cancelled",
          closed_at: iso,
          updated_at: iso,
          error: "replaced by a stronger limit order",
        })
        .eq("id", replaceOrder.id);
    }
    // Claim the setup first, so a retry or a second scan can't trade it twice.
    const { data: row, error: claimErr } = await admin
      .from(MT5_TABLE)
      .insert({
        setup_key: key,
        market: plan.market,
        label: plan.label,
        symbol,
        direction: plan.direction,
        order_type: request.actionType,
        volume: request.volume,
        entry: round(plan.entry, plan.decimals),
        // The stop is also at the broker (sent with the order).
        stop_loss: round(stopLevel, plan.decimals),
        take_profit: request.takeProfit,
        confidence_pct: plan.confidencePct,
        status: "pending",
        expires_at: plan.expiresAt,
      })
      .select("*")
      .maybeSingle();
    if (claimErr || !row) return "skipped: already traded";
    // The entries database (migration 20261130010000): flood mode and the spread paid at entry. Best effort:
    // a trade is never blocked by these columns.
    try {
      await admin.from(MT5_TABLE).update({ flood, spread_at_entry: spread }).eq("id", row.id);
    } catch {
      // columns not there yet: the trade still goes ahead
    }
    try {
      // Which strategy placed it (strategy-records.ts), so each one is judged on its own trades.
      const { strategyOf } = await import("./strategy-records");
      await admin
        .from(MT5_TABLE)
        .update({ strategy: strategyOf(plan.feeds as Record<string, unknown>) })
        .eq("id", row.id);
    } catch {
      // column not there yet: the trade still goes ahead
    }
    if (fibZoneNow) {
      // Where it opened against the previous high and low (fib-zone.ts), so each zone is judged on its own trades.
      try {
        await admin.from(MT5_TABLE).update({ fib_zone: fibZoneNow }).eq("id", row.id);
      } catch {
        // column not there yet (migration 20261221090000): the trade still goes ahead
      }
    }
    const res = await metaApi<TradeReply>("/trade", { method: "POST", body: request });
    const code = res.data?.stringCode ?? "";
    const ticket = res.data?.positionId || res.data?.orderId || null;
    const now = new Date().toISOString();
    if (!res.ok || !DONE.has(code) || !ticket) {
      const why = (res.data?.message || code || `MetaApi answered ${res.status}`).slice(0, 300);
      await admin
        .from(MT5_TABLE)
        .update({ status: "failed", error: why, updated_at: now })
        .eq("id", row.id);
      return `failed: ${why}`;
    }
    const market = plan.entryType === "market";
    const placed: Mt5Trade = {
      ...(row as Mt5Trade),
      ticket,
      status: market ? "open" : "pending",
      opened_at: market ? now : null,
    };
    await admin
      .from(MT5_TABLE)
      .update({
        ticket,
        status: placed.status,
        opened_at: placed.opened_at,
        updated_at: now,
      })
      .eq("id", row.id);
    if (market) await announce(admin, placed, "opened");
    return market ? "opened" : "pending order placed";
  } catch (e) {
    console.warn("[mt5] auto-trade failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

async function confRows(admin: Admin) {
  const cc = await import("./confidence-calibration");
  const { cached } = await import("./server-cache");
  return cached("conf-cal", 30 * 60_000, async () => {
    const { data } = await admin
      .from(MT5_TABLE)
      .select("confidence_pct, profit")
      .eq("status", "closed")
      .not("profit", "is", null)
      .gte("closed_at", new Date(Date.now() - cc.CAL_DAYS * 86_400_000).toISOString())
      .limit(3000);
    return (data ?? []) as import("./confidence-calibration").ConfResult[];
  }).catch(() => [] as import("./confidence-calibration").ConfResult[]);
}

/* ── The $30 cap on orders already at Vantage ───────────────────────────── */

async function enforceMaxLoss(
  admin: Admin,
  trades: Mt5Trade[],
  positions: Position[],
): Promise<void> {
  // Every open position on the account counts, the bot's or not (any trade), on MetaApi's own figure in the
  // account's money: profit plus swap.
  for (const p of positions) {
    const pnl = Number(p.profit ?? 0) + Number(p.swap ?? 0);
    if (!risk.hitMaxLoss(pnl)) continue;
    const res = await metaApi<TradeReply>("/trade", {
      method: "POST",
      body: { actionType: "POSITION_CLOSE_ID", positionId: String(p.id) },
    });
    const row = trades.find((t) => t.ticket === String(p.id));
    if (res.ok && DONE.has(res.data?.stringCode ?? "") && row)
      await admin
        .from(MT5_TABLE)
        .update({
          error: `closed at the $${risk.MAX_TRADE_LOSS_USD} loss cap`,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
    // the follow loop books the result from the deals, as for any close
  }
}

/* ── DCA ladders (dca-rules.ts) ────────────────────────────────────────── */

const DCA_KEY = "mt5.dca";

async function runLadders(admin: Admin, trades: Mt5Trade[], positions: Position[]): Promise<void> {
  const d = await import("./dca-rules");
  const { cached } = await import("./server-cache");
  let ladders: Record<string, import("./dca-rules").Ladder> = {};
  try {
    ladders = JSON.parse((await setting(admin, DCA_KEY)) ?? "{}");
  } catch {
    ladders = {};
  }
  const before = JSON.stringify(ladders);
  const price = new Map(positions.map((p) => [String(p.id), Number(p.currentPrice)]));
  const live = new Set(positions.map((p) => String(p.id)));
  // Finished ladders (nothing of theirs still open) are forgotten.
  for (const [root, l] of Object.entries(ladders))
    if (![root, ...l.adds.map((a) => a.ticket)].some((t) => live.has(t))) delete ladders[root];
  const balance = await cached("dca-balance", 60_000, () => realBalance(admin)).catch(() => null);
  const floorOk = balance != null && !belowFloor(balance);
  const spreads = await currentSpreads(admin).catch(() => ({}) as Record<string, number>);
  const inLadder = new Set(
    Object.values(ladders).flatMap((l) => [l.root, ...l.adds.map((a) => a.ticket)]),
  );
  const ladderMarkets = new Set(Object.values(ladders).map((l) => l.market));

  // DCA judges itself too (keep learning, 2026-12-10): a market where its ladders keep losing gets no new ladder,
  // except one test every few hours (probationDue).
  const dcaRows = await cached("dca-record", 5 * 60_000, async () => {
    const { data } = await admin
      .from(MT5_TABLE)
      .select("market, opened_at, profit, strategy")
      .eq("strategy", "dca")
      .eq("status", "closed")
      .gte("closed_at", new Date(Date.now() - 14 * 86_400_000).toISOString())
      .limit(1000);
    return (data ?? []) as import("./strategy-records").StrategyResult[];
  }).catch(() => [] as import("./strategy-records").StrategyResult[]);
  const { strategyBenched } = await import("./strategy-records");
  const { probationDue, bossBenched } = await import("./flood-rules");
  const dcaBenched = (m: string) => {
    if (bossBenched(m)) return true;
    if (!strategyBenched(dcaRows, m, "dca")) return false;
    const last = Math.max(
      0,
      ...dcaRows
        .filter((r) => r.market === m && r.opened_at)
        .map((r) => Date.parse(r.opened_at as string)),
    );
    return !probationDue(last || null);
  };
  // Start: an open trade half its stop distance against.
  if (floorOk)
    for (const t of trades) {
      if (t.status !== "open" || !t.ticket || inLadder.has(t.ticket) || !price.has(t.ticket))
        continue;
      if (t.setup_key?.startsWith("dca:") || t.label === TEST_LABEL || dcaBenched(t.market))
        continue;
      const start = d.shouldStart({
        direction: t.direction,
        entry: Number(t.entry),
        stop: Number(t.stop_loss),
        price: price.get(t.ticket) as number,
        market: t.market,
        lot: Number(t.volume),
        spread: Number(spreads[t.market] ?? 0),
        balance,
        ladderInMarket: ladderMarkets.has(t.market),
      });
      if (!start.ok) continue;
      const dp = Math.max(2, String(t.entry).split(".")[1]?.length ?? 2);
      const l: import("./dca-rules").Ladder = {
        root: t.ticket,
        market: t.market,
        symbol: t.symbol,
        direction: t.direction,
        entry: Number(t.entry),
        r: start.r,
        lot: Number(t.volume),
        tpMove: Math.abs(Number(t.take_profit) - Number(t.entry)) || start.r,
        decimals: dp,
        flood: !!t.flood,
        adds: [],
        startedAt: new Date().toISOString(),
      };
      const sl = round(d.ladderStop(l), dp);
      const m = await metaApi<TradeReply>("/trade", {
        method: "POST",
        body: {
          actionType: "POSITION_MODIFY",
          positionId: t.ticket,
          stopLoss: sl,
          takeProfit: Number(t.take_profit),
        },
      });
      if (!m.ok || !DONE.has(m.data?.stringCode ?? "")) continue;
      await admin
        .from(MT5_TABLE)
        .update({ stop_loss: sl, updated_at: new Date().toISOString() })
        .eq("id", t.id);
      ladders[t.ticket] = l;
      ladderMarkets.add(t.market);
    }

  // Adds: the same lot at 1R, 2R and 3R against, then every position's take profit to the new average.
  for (const l of Object.values(ladders)) {
    const p =
      price.get(l.root) ??
      [...l.adds]
        .reverse()
        .map((a) => price.get(a.ticket))
        .find((x) => x != null);
    if (p == null || !floorOk || !d.addDue(l, p)) continue;
    const n = l.adds.length + 1;
    const sl = round(d.ladderStop(l), l.decimals);
    const body = {
      actionType: l.direction === "BUY" ? "ORDER_TYPE_BUY" : "ORDER_TYPE_SELL",
      symbol: l.symbol,
      volume: l.lot,
      stopLoss: sl,
      takeProfit: round(
        d.ladderTp({ ...l, adds: [...l.adds, { ticket: "", entry: p }] }),
        l.decimals,
      ),
      comment: `OG B0T DCA ${n}`,
      clientId: clientIdFor(`dca:${l.root}:${n}`),
    };
    const { data: row, error } = await admin
      .from(MT5_TABLE)
      .insert({
        setup_key: `dca:${l.root}:${n}`,
        market: l.market,
        label: `DCA ${n}`,
        symbol: l.symbol,
        direction: l.direction,
        order_type: body.actionType,
        volume: l.lot,
        entry: round(p, l.decimals),
        stop_loss: sl,
        take_profit: body.takeProfit,
        confidence_pct: 0,
        status: "pending",
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      })
      .select("id")
      .maybeSingle();
    if (error || !row) continue; // already added (the claim stops a second add)
    const res = await metaApi<TradeReply>("/trade", { method: "POST", body });
    const ticket = res.data?.positionId || res.data?.orderId || null;
    const now = new Date().toISOString();
    if (!res.ok || !DONE.has(res.data?.stringCode ?? "") || !ticket) {
      await admin
        .from(MT5_TABLE)
        .update({
          status: "failed",
          error: (res.data?.message ?? "DCA add failed").slice(0, 300),
          updated_at: now,
        })
        .eq("id", (row as { id: string }).id);
      continue;
    }
    await admin
      .from(MT5_TABLE)
      .update({ ticket, status: "open", opened_at: now, updated_at: now, flood: l.flood })
      .eq("id", (row as { id: string }).id);
    // Best effort: the strategy column may not be there yet.
    await admin
      .from(MT5_TABLE)
      .update({ strategy: "dca" })
      .eq("id", (row as { id: string }).id);
    l.adds.push({ ticket: String(ticket), entry: p });
    // Every position of the ladder closes together at the new average's take profit.
    const tp = round(d.ladderTp(l), l.decimals);
    for (const tk of [l.root, ...l.adds.map((a) => a.ticket)]) {
      if (!live.has(tk) && tk !== String(ticket)) continue;
      await metaApi<TradeReply>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_MODIFY", positionId: tk, stopLoss: sl, takeProfit: tp },
      });
      await admin
        .from(MT5_TABLE)
        .update({ take_profit: tp, stop_loss: sl, updated_at: now })
        .eq("ticket", tk);
    }
  }

  if (JSON.stringify(ladders) !== before)
    await admin
      .from("site_content")
      .upsert(
        { key: DCA_KEY, value: JSON.stringify(ladders), updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
}

/* ── A one-off test trade ─────────────────────────────────────────────── */

export const TEST_TRADE_KEY = "mt5.testTrade";
export const TEST_LABEL = "TEST";

/**
 * The test trade's levels at Vantage's price: a 0.01 lot market order with
 * a take profit `move` away and the bot's hidden stop the same distance
 * behind (the Boss, 2026-11-28: "do a manual 0.01 lot size trade test"). Pure.
 */
export function testTradeLevels(
  direction: "BUY" | "SELL",
  q: { bid: number; ask: number },
  move: number,
  dp = 2,
): { entry: number; takeProfit: number; stop: number } {
  const buy = direction === "BUY";
  const entry = buy ? q.ask : q.bid;
  return {
    entry: round(entry, dp),
    takeProfit: round(buy ? entry + move : entry - move, dp),
    stop: round(buy ? entry - move : entry + move, dp),
  };
}

/**
 * Places the Boss's one-off test trade when one has been asked for in the
 * last 10 minutes (site_content TEST_TRADE_KEY, {market, direction, at}).
 * The request is cleared first, so it can only ever place once. Bitcoin by
 * default (it trades at the weekend). The trade is followed like any other:
 * take profit at Vantage, hidden stop closed at market by guardHiddenStops,
 * booked by followAutoTrades; it isn't announced in the signals group. Says
 * what happened. Never throws.
 */
export async function maybeTestTrade(admin: Admin, now = Date.now()): Promise<string> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", TEST_TRADE_KEY)
      .maybeSingle();
    const raw = (data as { value?: string } | null)?.value;
    if (!raw) return "none";
    let ask: { market?: string; direction?: string; at?: string } = {};
    try {
      ask = JSON.parse(raw);
    } catch {
      ask = {};
    }
    // Cleared first: one request, one trade at most.
    await admin.from("site_content").delete().eq("key", TEST_TRADE_KEY);
    if (!(now - Date.parse(ask.at ?? "") <= 10 * 60_000)) return "stale request";
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return "MetaApi not set up";
    const market = ask.market === "XAUUSD" ? "XAUUSD" : "BTCUSD";
    const direction = ask.direction === "SELL" ? "SELL" : "BUY";
    const { brokerQuote } = await import("./broker-quotes.server");
    const q = await brokerQuote(market);
    if (!q) return "no Vantage price";
    // About a dollar each way on 0.01 lot (bitcoin $100, gold $1).
    const move = market === "BTCUSD" ? 100 : 1;
    const lv = testTradeLevels(direction, q, move, 2);
    const symbol = brokerSymbol(market);
    const tag = `t${now.toString(36)}`;
    const { data: row, error } = await admin
      .from(MT5_TABLE)
      .insert({
        setup_key: `TEST|${market}|${now}`,
        market,
        label: TEST_LABEL,
        symbol,
        direction,
        order_type: direction === "BUY" ? "ORDER_TYPE_BUY" : "ORDER_TYPE_SELL",
        volume: AUTOTRADE_LOT,
        entry: lv.entry,
        stop_loss: lv.stop,
        take_profit: lv.takeProfit,
        confidence_pct: null,
        status: "pending",
      })
      .select("*")
      .maybeSingle();
    if (error || !row) return "couldn't record it";
    const res = await metaApi<TradeReply>("/trade", {
      method: "POST",
      body: {
        actionType: direction === "BUY" ? "ORDER_TYPE_BUY" : "ORDER_TYPE_SELL",
        symbol,
        volume: AUTOTRADE_LOT,
        takeProfit: lv.takeProfit,
        // The broker stop goes with the order too (the Boss's rule, 2026-11-30).
        stopLoss: lv.stop,
        comment: "OG B0T test",
        clientId: clientIdFor(tag),
      },
    });
    const code = res.data?.stringCode ?? "";
    const ticket = res.data?.positionId || res.data?.orderId || null;
    const iso = new Date().toISOString();
    if (!res.ok || !DONE.has(code) || !ticket) {
      const why = (res.data?.message || code || `MetaApi answered ${res.status}`).slice(0, 300);
      await admin
        .from(MT5_TABLE)
        .update({ status: "failed", error: why, updated_at: iso })
        .eq("id", (row as Mt5Trade).id);
      return `failed: ${why}`;
    }
    await admin
      .from(MT5_TABLE)
      .update({ ticket, status: "open", opened_at: iso, updated_at: iso })
      .eq("id", (row as Mt5Trade).id);
    return `opened ${direction} ${market} 0.01 at ${lv.entry}, TP ${lv.takeProfit}, hidden stop ${lv.stop}`;
  } catch (e) {
    console.warn("[mt5] test trade failed", e instanceof Error ? e.message : "error");
    return "failed: error";
  }
}

/* ── The Boss's close buttons ─────────────────────────────────────────── */

/**
 * The Boss's open Vantage positions that the bot opened (in mt5_trades), with
 * their running profit from MetaApi. Positions he opened by hand in MT5 are
 * never listed. Empty when MetaApi isn't set up or can't be read.
 */
export async function openMt5Positions(
  admin: Admin,
): Promise<{ id: string; ticket: string; profit: number }[]> {
  await loadLinkedAccount(admin);
  if (!metaApiConfigured()) return [];
  const { data } = await admin.from(MT5_TABLE).select("id, ticket").eq("status", "open").limit(100);
  const ours = ((data ?? []) as { id: string; ticket: string | null }[]).filter((t) => t.ticket);
  if (!ours.length) return [];
  const res = await metaApi<Position[]>("/positions");
  if (!res.ok || !Array.isArray(res.data)) return [];
  const live = new Map(res.data.map((p) => [String(p.id), Number(p.profit) || 0]));
  return ours
    .filter((t) => live.has(String(t.ticket)))
    .map((t) => ({ id: t.id, ticket: String(t.ticket), profit: live.get(String(t.ticket)) ?? 0 }));
}

/**
 * The Boss's "close all in profit" or "close ALL" (close-trades.server.ts):
 * closes the bot's Vantage positions at market straight away, those in
 * profit or all of them. followAutoTrades books each result. Returns how
 * many closed. Never throws.
 */
export async function closeMt5Positions(admin: Admin, mode: "profit" | "all"): Promise<number> {
  try {
    const list = (await openMt5Positions(admin)).filter((p) => mode === "all" || p.profit > 0);
    let closed = 0;
    for (const p of list) {
      closingNow.set(p.ticket, Date.now());
      const res = await metaApi<TradeReply>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_CLOSE_ID", positionId: p.ticket },
      });
      if (res.ok && DONE.has(res.data?.stringCode ?? "")) closed++;
    }
    return closed;
  } catch (e) {
    console.warn("[mt5] close all failed", e instanceof Error ? e.message : "error");
    return 0;
  }
}

/* ── The hidden stop ──────────────────────────────────────────────────── */

/**
 * Whether the bot's own stop has been reached at Vantage's price: a buy
 * closes on the bid, a sell on the ask (the spread always counts). Pure.
 */
export function hiddenStopHit(
  t: { direction: "BUY" | "SELL"; stop_loss: number | null },
  q: { bid: number; ask: number },
): boolean {
  const stop = Number(t.stop_loss);
  if (!(stop > 0)) return false;
  return t.direction === "BUY" ? q.bid <= stop : q.ask >= stop;
}

// Positions a close was just sent for (ticket → when), so a 12-second pass
// doesn't send it again while the minute watcher catches up.
const closingNow = new Map<string, number>();

type EndedRow = {
  market: string;
  label: string;
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  tp3: number;
  pip: number | null;
  decimals: number;
  status: string;
  feeds?: { closedBy?: string } | null;
};

/**
 * Every tracker pass (12 seconds): each open MT5 position is closed at
 * market when Vantage's price reaches the bot's hidden stop, or when its
 * signal has ended some other way (time limit, the Boss's close in profit,
 * a cancel). followAutoTrades then books the result and the copy bot
 * announces it. Never throws; a failed price read closes nothing.
 */
export async function guardHiddenStops(admin: Admin, now = Date.now()): Promise<number> {
  try {
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return 0;
    const { data } = await admin
      .from(MT5_TABLE)
      .select("id, setup_key, market, direction, stop_loss, ticket, status")
      .eq("status", "open")
      .limit(50);
    const trades = ((data ?? []) as Mt5Trade[]).filter((t) => t.ticket);
    if (!trades.length) return 0;
    // Their signals: ended ones close the position too.
    const { setupKey } = await import("./signal-results.server");
    const { ACTIVE_STATUSES } = await import("./trade-signal-outcome");
    const { data: sigs } = await admin
      .from("trade_signals")
      .select("market, label, direction, entry, stop, tp1, tp2, tp3, pip, decimals, status, feeds")
      .eq("sender_worker", "trade")
      .in("market", [...new Set(trades.map((t) => t.market))])
      .gte("created_at", new Date(now - 3 * 86_400_000).toISOString())
      .limit(500);
    const ended = new Set<string>();
    const live = new Set<string>();
    // Closed because bitcoin's 5-minute bias turned: the MT5 trade closes too, even with Aim low on.
    const rebiased = new Set<string>();
    for (const s of (sigs ?? []) as EndedRow[]) {
      const key = setupKey({ id: "", ...s });
      ((ACTIVE_STATUSES as string[]).includes(s.status) ? live : ended).add(key);
      if (s.feeds?.closedBy === "rebias") rebiased.add(key);
    }
    const { brokerQuote } = await import("./broker-quotes.server");
    const aimLow = await aimLowOn(admin);
    let closed = 0;
    for (const t of trades) {
      const ticket = String(t.ticket);
      if ((closingNow.get(ticket) ?? 0) > now - 30_000) continue;
      let why: string | null = null;
      // 🎯 Aim low: the trade runs to its own $ levels, not the signal's end.
      if (
        ended.has(t.setup_key) &&
        !live.has(t.setup_key) &&
        (!aimLow || rebiased.has(t.setup_key))
      )
        why = rebiased.has(t.setup_key) ? "5-minute bias turned" : "signal ended";
      else {
        const q = await brokerQuote(t.market).catch(() => null);
        if (q && hiddenStopHit(t, q)) why = "hidden stop";
      }
      if (!why) continue;
      closingNow.set(ticket, now);
      const res = await metaApi<TradeReply>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_CLOSE_ID", positionId: ticket },
      });
      if (res.ok && DONE.has(res.data?.stringCode ?? "")) closed++;
      else
        console.warn(
          "[mt5] market close failed",
          why,
          (res.data?.message ?? String(res.status)).slice(0, 120),
        );
    }
    return closed;
  } catch (e) {
    console.warn("[mt5] hidden stop check failed", e instanceof Error ? e.message : "error");
    return 0;
  }
}

/* ── Following trades ─────────────────────────────────────────────────── */

type Position = { id: string; profit?: number; swap?: number; currentPrice?: number };
type Order = { id: string };
type Deal = {
  positionId?: string;
  profit?: number;
  swap?: number;
  commission?: number;
  entryType?: string;
  time?: string;
};

/** When the position opened, from its first entry deal (or its earliest deal); null when the broker gave no time. */
export function openedFromDeals(deals: Deal[]): string | null {
  const times = deals
    .filter((d) => !d.entryType || d.entryType === "DEAL_ENTRY_IN")
    .map((d) => Date.parse(d.time ?? ""))
    .filter(Number.isFinite);
  return times.length ? new Date(Math.min(...times)).toISOString() : null;
}

/** The trade's realised result from its deals (profit, swap and commission). */
export function dealResult(deals: Deal[]): number {
  return (
    Math.round(
      deals.reduce(
        (n, d) => n + (Number(d.profit) || 0) + (Number(d.swap) || 0) + (Number(d.commission) || 0),
        0,
      ) * 100,
    ) / 100
  );
}

/**
 * One pass over the Boss's live trades (the minute watcher calls this):
 * pending orders that filled or expired, and positions that closed. Never throws.
 */
/** The Boss's trade hold time in minutes (copy settings holdMin; 0 means no limit). Never throws. */
async function holdMinutes(admin: Admin): Promise<number> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings } = await import("./copy-feed");
    return copySettings((data as { value?: string } | null)?.value).holdMin ?? 0;
  } catch {
    return 0;
  }
}

export async function followAutoTrades(admin: Admin, now = Date.now()): Promise<number> {
  try {
    await loadLinkedAccount(admin);
    if (!metaApiConfigured()) return 0;
    const { data, error } = await admin
      .from(MT5_TABLE)
      .select("*")
      .in("status", ["pending", "open"])
      .limit(300);
    if (error || !data?.length) return 0;
    let trades = data as Mt5Trade[];
    const [positions, orders] = await Promise.all([
      metaApi<Position[]>("/positions"),
      metaApi<Order[]>("/orders"),
    ]);
    // Without a clean read, judge nothing (a blip mustn't close trades).
    if (
      !positions.ok ||
      !orders.ok ||
      !Array.isArray(positions.data) ||
      !Array.isArray(orders.data)
    )
      return 0;
    const open = new Set(positions.data.map((p) => String(p.id)));
    // At most PENDING_PER_SIDE waiting on one market and side: the extras are cancelled at the broker (the
    // Boss, 2026-12-05: about 70 BTC sell limits a few points apart). Strongest, then oldest, stay.
    {
      const { trimPendingBook } = await import("./flood-rules");
      const extra = trimPendingBook(
        trades
          .filter((t) => t.status === "pending" && t.ticket && !open.has(t.ticket))
          .map((t) => ({
            ...t,
            confidence: Number(t.confidence_pct ?? 0),
            createdAt: t.created_at,
          })),
      );
      // Under the balance floor every waiting order goes, not just the extra ones (the Boss, 2026-12-10).
      // Only a fresh balance (the last 15 minutes) counts: an old or zero reading isn't the account now.
      const lastBal = await (async () => {
        try {
          const v = JSON.parse((await setting(admin, LAST_BALANCE_KEY)) ?? "null") as {
            balance?: number;
            at?: string;
          } | null;
          const fresh = Date.now() - Date.parse(String(v?.at ?? "")) < 15 * 60_000;
          return fresh ? Number(v?.balance) : NaN;
        } catch {
          return NaN;
        }
      })();
      const newsCut = new Set<string>();
      // Big news coming or just out (flood-rules.ts floodNewsPause): HFT and flood orders still waiting on that
      // market are cancelled, so none fills in the spike (clearing pending orders is always allowed, the Boss, 2026-12-05).
      {
        const { floodNewsPause } = await import("./flood-rules");
        const newsNow = await import("./trade-signal-context.server")
          .then((m) => m.economicCalendar())
          .catch(() => []);
        const keep = new Set(extra.map((t) => t.id));
        for (const t of trades)
          if (
            t.flood &&
            t.status === "pending" &&
            t.ticket &&
            !open.has(t.ticket) &&
            !keep.has(t.id) &&
            floodNewsPause(t.market, newsNow)
          ) {
            extra.push({
              ...t,
              confidence: Number(t.confidence_pct ?? 0),
              createdAt: t.created_at,
            });
            newsCut.add(t.id);
          }
      }
      // Past its own fill window: a waiting order whose expiry has gone by is cancelled at the broker
      // (found 2026-12-20: three currency limits still "waiting" a day after their window, kept on the live
      // page). Clearing waiting orders is always allowed (the Boss, 2026-12-05).
      const lateCut = new Set<string>();
      {
        const keep = new Set(extra.map((t) => t.id));
        const { pendingPastWindow } = await import("./flood-rules");
        for (const t of trades)
          if (
            t.status === "pending" &&
            t.ticket &&
            !open.has(t.ticket) &&
            !keep.has(t.id) &&
            pendingPastWindow(t.expires_at, t.created_at, now)
          ) {
            extra.push({
              ...t,
              confidence: Number(t.confidence_pct ?? 0),
              createdAt: t.created_at,
            });
            lateCut.add(t.id);
          }
      }
      if (belowFloor(lastBal)) {
        await floorAlert(admin, lastBal);
        const keep = new Set(extra.map((t) => t.id));
        for (const t of trades)
          if (t.status === "pending" && t.ticket && !open.has(t.ticket) && !keep.has(t.id))
            extra.push({
              ...t,
              confidence: Number(t.confidence_pct ?? 0),
              createdAt: t.created_at,
            });
      }
      const gone = new Set<string>();
      for (const t of extra.slice(0, 40)) {
        const c = await metaApi<TradeReply>("/trade", {
          method: "POST",
          body: { actionType: "ORDER_CANCEL", orderId: t.ticket },
        });
        const code = c.data?.stringCode ?? "";
        // Done, or the broker no longer has it: either way it isn't waiting any more.
        const done = c.ok && DONE.has(code);
        const notThere = /INVALID_ORDER|NOT_FOUND|RETCODE_INVALID/i.test(
          `${code} ${c.data?.message ?? ""}`,
        );
        if (!done && !notThere) continue;
        const iso = new Date(now).toISOString();
        await admin
          .from(MT5_TABLE)
          .update({
            status: "cancelled",
            closed_at: iso,
            updated_at: iso,
            error: newsCut.has(t.id)
              ? "cancelled: big news due"
              : lateCut.has(t.id)
                ? "cancelled: its fill window ran out"
                : "trimmed: too many waiting on one side",
          })
          .eq("id", t.id);
        gone.add(t.id);
      }
      if (gone.size) trades = trades.filter((t) => !gone.has(t.id));
    }
    // Flood trail (the Boss, 2026-12-10: "trail sl from when order gets clear of spread", flood-rules.ts
    // floodTrailStop; replaces the 2026-12-09 break-even): clear of the spread, the stop locks half the gain at
    // Vantage and follows it forward, so it can only stop out in profit.
    {
      const { floodTrailStop } = await import("./flood-rules");
      const price = new Map(positions.data.map((p) => [String(p.id), Number(p.currentPrice)]));
      const floods = trades.filter(
        (t) => t.flood && t.status === "open" && t.ticket && price.has(t.ticket),
      );
      const spreadsNow = floods.length
        ? await currentSpreads(admin).catch(() => ({}) as Record<string, number>)
        : {};
      for (const t of floods.slice(0, 20)) {
        const be = floodTrailStop(
          { direction: t.direction, entry: Number(t.entry), stop: Number(t.stop_loss) },
          price.get(t.ticket as string) as number,
          Number(spreadsNow[t.market] ?? 0),
        );
        if (be == null) continue;
        const dp = String(t.entry).split(".")[1]?.length ?? 2;
        const sl = round(be, Math.max(dp, 2));
        const res = await metaApi<TradeReply>("/trade", {
          method: "POST",
          body: {
            actionType: "POSITION_MODIFY",
            positionId: t.ticket,
            stopLoss: sl,
            takeProfit: Number(t.take_profit),
          },
        });
        if (res.ok && DONE.has(res.data?.stringCode ?? "")) {
          t.stop_loss = sl;
          await admin
            .from(MT5_TABLE)
            .update({ stop_loss: sl, updated_at: new Date(now).toISOString() })
            .eq("id", t.id);
        }
      }
    }
    // 🤖 EA MODE's own exits on its open trades (ea-mode.server.ts): early cut, time stop, breakeven and the ATR trail.
    await import("./ea-mode.server")
      .then((m) => m.manageEaTrades(admin, trades, positions.data ?? [], now))
      .catch((e) => console.warn("[mt5] ea manage", e instanceof Error ? e.message : "error"));
    // The $30 cap (the Boss, 2026-12-11: "just close manually if it hits the cap"): any open trade down $30 is
    // closed at market. Waiting orders and lots are left as they are.
    await enforceMaxLoss(admin, trades, positions.data).catch((e) =>
      console.warn("[mt5] max loss", e instanceof Error ? e.message : "error"),
    );
    // DCA ladders (the Boss, 2026-12-10, dca-rules.ts): up to 3 adds at the same lot, one shared stop at 4R, one
    // ladder per market, never one whose worst case is over 10% of the balance, never under the balance floor.
    await runLadders(admin, trades, positions.data).catch((e) =>
      console.warn("[mt5] dca", e instanceof Error ? e.message : "error"),
    );
    // Each open trade's value on its "I have placed…" message, every minute (the Boss, 2026-12-01).
    const value = new Map(
      positions.data.map((p) => [String(p.id), Number(p.profit ?? 0) + Number(p.swap ?? 0)]),
    );
    for (const t of trades)
      if (t.status === "open" && t.ticket && value.has(t.ticket))
        await liveAnnounce(admin, t, value.get(t.ticket) ?? null);
    await sweepClosedAnnouncements(admin, now);
    const waiting = new Set(orders.data.map((o) => String(o.id)));
    let changed = 0;
    // Hold time (the Boss, 2026-12-01): an open trade past its hold time is closed at market, but only when
    // it isn't losing (the Boss, 2026-12-11: the hold setting "doesn't close negative trades"). A trade in
    // the red keeps running on its stop and take profit instead of being timed out into a loss.
    const holdMin = await holdMinutes(admin);
    const { holdExpired } = await import("./risk-sizing");
    for (const t of trades) {
      if (!t.ticket) {
        // Never reached Vantage (no ticket) and its window is over: it can't fill, so it stops "waiting"
        // (found 2026-12-20: a gold buy limit from 3 Dec still showing on the live page).
        const { pendingPastWindow } = await import("./flood-rules");
        if (t.status === "pending" && pendingPastWindow(t.expires_at, t.created_at, now)) {
          const iso = new Date(now).toISOString();
          await admin
            .from(MT5_TABLE)
            .update({
              status: "failed",
              closed_at: iso,
              updated_at: iso,
              error: "never reached Vantage",
            })
            .eq("id", t.id);
          changed++;
        }
        continue;
      }
      if (t.status === "open" && open.has(t.ticket) && holdExpired(t.opened_at, now, holdMin)) {
        // Only when we can see it isn't losing; an unknown profit is left alone rather than risk closing a loser.
        const pnl = value.get(t.ticket);
        if (pnl != null && pnl >= 0) {
          await metaApi("/trade", {
            method: "POST",
            body: { actionType: "POSITION_CLOSE_ID", positionId: t.ticket },
          });
          changed++;
        }
        continue;
      }
      const iso = new Date(now).toISOString();
      if (t.status === "pending") {
        if (waiting.has(t.ticket)) continue;
        if (open.has(t.ticket)) {
          await admin
            .from(MT5_TABLE)
            .update({ status: "open", opened_at: iso, updated_at: iso })
            .eq("id", t.id);
          await announce(admin, { ...t, status: "open" }, "opened");
          changed++;
          continue;
        }
      } else if (open.has(t.ticket)) continue;
      // Gone from both lists: closed, or a pending order that expired unfilled.
      const deals = await metaApi<Deal[]>(
        `/history-deals/position/${encodeURIComponent(t.ticket)}`,
      );
      if (!deals.ok || !Array.isArray(deals.data)) continue;
      if (!deals.data.length) {
        if (t.status === "pending") {
          const set = Date.parse(t.expires_at ?? "");
          const exp = Number.isFinite(set) ? set : Date.parse(t.created_at) + 24 * 3_600_000;
          if (now < exp + 60_000) continue;
          await admin
            .from(MT5_TABLE)
            .update({ status: "cancelled", closed_at: iso, updated_at: iso })
            .eq("id", t.id);
          changed++;
        }
        continue;
      }
      const profit = dealResult(deals.data);
      // A waiting order that filled and closed between two checks never got its opened time, so the results
      // checks and benches (which read opened_at) didn't see it, and those were mostly fast losers (2026-12-21).
      const opened_at = t.opened_at ?? openedFromDeals(deals.data) ?? iso;
      const closed: Mt5Trade = { ...t, status: "closed", profit, closed_at: iso, opened_at };
      await admin
        .from(MT5_TABLE)
        .update({ status: "closed", profit, closed_at: iso, updated_at: iso, opened_at })
        .eq("id", t.id);
      // Closed trades don't stay in the group (the Boss, 2026-12-03: "don't keep closed trades displayed
      // in group"): its "I have placed…" message goes, no close message is posted, and the score post (the
      // tally and balance) is refreshed with the result. A pending order that filled and closed between two
      // checks is never announced at all.
      await liveAnnounce(admin, closed, profit, true);
      await refreshScoreQuietly(admin);
      changed++;
    }
    return changed;
  } catch (e) {
    console.warn("[mt5] follow failed", e instanceof Error ? e.message : "error");
    return 0;
  }
}

/* ── The copy-trade bot ───────────────────────────────────────────────── */

const usd = (n: number) =>
  `${n < 0 ? "−" : "+"}$${Math.abs(n).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** What the copy bot posts (pure, so it can be tested). */
/** The trade's value right now, in profit or loss (the Boss, 2026-12-01). Pure. */
export function liveValueLine(profit: number | null): string {
  if (profit == null || !Number.isFinite(profit)) return "⏳ Now: reading the position…";
  if (profit > 0) return `📈 Now: ${usd(profit)} in profit`;
  if (profit < 0) return `📉 Now: ${usd(profit)} in loss`;
  return "⚖️ Now: $0.00";
}

export function announceText(
  t: Mt5Trade,
  event: "opened" | "closed",
  live: number | null = 0,
): string {
  // Just what was placed, then its value (the Boss, 2026-12-01: "I have placed a buy or sell on x pair
  // @ x lot. Then show the current value of the trade position"); kept up to date by followAutoTrades.
  if (event === "opened")
    return [
      `${t.direction === "BUY" ? "🟢" : "🔴"} I have placed a ${t.direction === "BUY" ? "buy" : "sell"} on ${t.symbol} @ ${t.volume} lot`,
      liveValueLine(live),
    ].join("\n");
  const won = Number(t.profit) > 0;
  return [
    `🤖 COPY BOT · ${won ? "✅ CLOSED IN PROFIT" : Number(t.profit) < 0 ? "🛑 CLOSED AT A LOSS" : "⚖️ CLOSED FLAT"}`,
    `${t.symbol} ${t.direction} ${t.volume} lot · ${usd(Number(t.profit) || 0)}`,
    won ? "Bag secured. Copiers got paid too." : "Took the hit, moving on. That's trading.",
  ].join("\n");
}

/** The enabled copy-trade worker, if one is set up. */
async function copyBot(admin: Admin): Promise<{ id: string } | null> {
  const { data } = await admin
    .from("telegram_worker_bots")
    .select("id")
    .eq("role", "copy")
    .eq("enabled", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return (data as { id: string } | null) ?? null;
}

/** Posts a trade to the signals chat as the copy bot, with the copy link. */
async function announce(admin: Admin, t: Mt5Trade, event: "opened" | "closed") {
  // A test trade stays out of the signals group.
  if (t.label === TEST_LABEL) return;
  try {
    const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
    if (!key) return;
    const bot = await copyBot(admin);
    if (!bot) return;
    const { signalsChatId } = await import("./signal-chat.server");
    const chatId = await signalsChatId();
    if (chatId === null) return;
    const f = await import("./telegram-fleet.server");
    // Golden rule: in a group the worker only posts where the Gaffer is and it's on duty.
    if (chatId < 0) {
      const { managedGroup } = await import("./telegram-worker.server");
      const group = await managedGroup(admin, chatId);
      if (group && group.chat_type !== "channel" && !(await f.fleetAllowed(bot.id, chatId))) return;
    }
    const link = await copyLink(admin);
    const sent = await f.fleetApi<{ message_id?: number }>(
      bot.id,
      "sendMessage",
      {
        chat_id: chatId,
        text: announceText(t, event),
        disable_web_page_preview: true,
        ...(link
          ? { reply_markup: { inline_keyboard: [[{ text: "📋 Copy my trades", url: link }]] } }
          : {}),
      },
      key,
    );
    // The balance post always goes last, so it's the one in everyone's notification (the Boss, 2026-12-01):
    // after a trade message it's posted again underneath.
    if (sent.ok) {
      const { refreshScore } = await import("./signal-chat.server");
      await refreshScore(admin, chatId).catch(() => "failed");
    }
    // The opened message is kept up to date with the trade's value (liveAnnounce).
    const mid = sent.ok ? sent.result?.message_id : undefined;
    if (event === "opened" && mid)
      await admin.from("site_content").upsert(
        {
          key: announceKey(t.id),
          value: JSON.stringify({ chat: chatId, mid, bot: bot.id, last: 0 }),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" },
      );
  } catch {
    /* announcing is best effort */
  }
}

const announceKey = (tradeId: string) => `mt5.announce.${tradeId}`;

/**
 * The tally from the Boss's real closed trades (the Boss, 2026-12-01: the last dot was red while the last
 * trade "closed in profit"): each closed trade since `since`, oldest first, won when it made money and lost
 * when it lost (a flat close isn't counted), so the dots, the win rate and the balance always agree with the
 * "CLOSED IN PROFIT / AT A LOSS" messages. Null when it can't be read or nothing has closed. Never throws.
 */
export async function realTradeForm(
  admin: Admin,
  since: string | null,
): Promise<{ form: ("won" | "lost")[]; wins: number; losses: number } | null> {
  try {
    let q = admin
      .from(MT5_TABLE)
      .select("profit, closed_at, label")
      .eq("status", "closed")
      .not("closed_at", "is", null)
      .order("closed_at", { ascending: true })
      .limit(1000);
    if (since) q = q.gte("closed_at", since);
    const { data, error } = await q;
    if (error) return null;
    const form = realForm((data ?? []) as { profit: unknown; label: string | null }[]);
    if (!form.length) return null;
    return {
      form,
      wins: form.filter((f) => f === "won").length,
      losses: form.filter((f) => f === "lost").length,
    };
  } catch {
    return null;
  }
}

/** Won or lost for each closed trade by its profit, leaving out test trades and flat closes. Pure. */
export function realForm(rows: { profit: unknown; label: string | null }[]): ("won" | "lost")[] {
  return rows
    .filter(
      (r) => r.label !== TEST_LABEL && Number.isFinite(Number(r.profit)) && Number(r.profit) !== 0,
    )
    .map((r) => (Number(r.profit) > 0 ? "won" : "lost"));
}

/**
 * Deletes a closed trade's "I have placed…" message from the group and forgets where it was (the pointer is
 * only a message id, not trade data; the trade itself stays in mt5_trades). Best effort, never throws.
 */
async function removeAnnounce(
  admin: Admin,
  tradeId: string,
  a: { chat: number; mid: number; bot: string },
  key: string,
): Promise<void> {
  try {
    const f = await import("./telegram-fleet.server");
    const res = await f.fleetApi(
      a.bot,
      "deleteMessage",
      { chat_id: a.chat, message_id: a.mid },
      key,
    );
    // Gone, or too old for Telegram to delete (48 hours): either way nothing more to do with it.
    if (
      res.ok ||
      /not found|can't be deleted|message to delete/i.test(String(res.description ?? ""))
    )
      await admin.from("site_content").delete().eq("key", announceKey(tradeId));
  } catch {
    /* best effort */
  }
}

/** The score post (tally and balance) brought up to date after a close. Never throws. */
async function refreshScoreQuietly(admin: Admin): Promise<void> {
  try {
    const { signalsChatId, refreshScore } = await import("./signal-chat.server");
    const chatId = await signalsChatId();
    if (chatId !== null) await refreshScore(admin, chatId);
  } catch {
    /* best effort */
  }
}

/**
 * Clears closed trades' messages still in the group from before the change (their pointers say done), a
 * 25 at a time, at most every 2 minutes; once none are left it's one small read. Never throws.
 */
let closedSweepAt = 0;
export async function sweepClosedAnnouncements(admin: Admin, now = Date.now()): Promise<number> {
  if (now - closedSweepAt < 2 * 60_000) return 0;
  closedSweepAt = now;
  try {
    const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
    if (!key) return 0;
    const { data } = await admin
      .from("site_content")
      .select("key, value")
      .like("key", "mt5.announce.%")
      .like("value", '%"done":true%')
      .limit(25);
    let n = 0;
    for (const row of (data ?? []) as { key: string; value: string }[]) {
      const a = JSON.parse(row.value || "null") as {
        chat?: number;
        mid?: number;
        bot?: string;
      } | null;
      if (!a?.chat || !a.mid || !a.bot) continue;
      await removeAnnounce(
        admin,
        row.key.slice("mt5.announce.".length),
        {
          chat: a.chat,
          mid: a.mid,
          bot: a.bot,
        },
        key,
      );
      n++;
    }
    return n;
  } catch {
    return 0;
  }
}

/**
 * Edits the copy bot's "I have placed…" message with the trade's value now (open) or its result
 * (closed). Only when the value changed by a cent. Best effort, never throws.
 */
async function liveAnnounce(admin: Admin, t: Mt5Trade, profit: number | null, closed = false) {
  try {
    if (t.label === TEST_LABEL || profit == null) return;
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", announceKey(t.id))
      .maybeSingle();
    const a = JSON.parse((data as { value?: string } | null)?.value ?? "null") as {
      chat?: number;
      mid?: number;
      bot?: string;
      last?: number;
      done?: boolean;
    } | null;
    if (!a?.chat || !a.mid || !a.bot || a.done) return;
    const value = Math.round(profit * 100) / 100;
    if (!closed && value === a.last) return;
    const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
    if (!key) return;
    const f = await import("./telegram-fleet.server");
    if (closed) {
      await removeAnnounce(admin, t.id, { chat: a.chat, mid: a.mid, bot: a.bot }, key);
      return;
    }
    const link = await copyLink(admin);
    const head = announceText(t, "opened").split("\n")[0];
    const tail = closed
      ? `${value > 0 ? "✅ Closed" : value < 0 ? "🛑 Closed" : "⚖️ Closed"}: ${usd(value)}`
      : liveValueLine(value);
    await f.fleetApi(
      a.bot,
      "editMessageText",
      {
        chat_id: a.chat,
        message_id: a.mid,
        text: `${head}\n${tail}`,
        disable_web_page_preview: true,
        ...(link
          ? { reply_markup: { inline_keyboard: [[{ text: "📋 Copy my trades", url: link }]] } }
          : {}),
      },
      key,
    );
    await admin.from("site_content").upsert(
      {
        key: announceKey(t.id),
        value: JSON.stringify({ ...a, last: value, ...(closed ? { done: true } : {}) }),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );
  } catch {
    /* best effort */
  }
}

/** What the copy bot says when someone talks to it. */
export async function copyBotReply(
  admin: Admin,
  opts: { boss?: boolean } = {},
): Promise<{ text: string; link: string | null; buttons: { text: string; url: string }[] }> {
  const link = await copyLink(admin);
  const buttons: { text: string; url: string }[] = [];
  if (link) buttons.push({ text: "📋 Copy my trades", url: link });
  let text = link
    ? "🤖 I'm the Boss's copy bot. Every trade the Boss's account takes on the OG B0T signals gets copied to yours automatically. Tap below to set up copy trading on Vantage."
    : "🤖 I'm the Boss's copy bot. Copy trading opens soon; watch this space.";
  if (opts.boss) {
    // The Boss only: the connection status, and a button to the secure connect form (no password here).
    const { loadLinkedAccount } = await import("./mt5-link.server");
    const acc = await loadLinkedAccount(admin);
    text += acc
      ? `\n\n🔌 MT5 connected: ${acc.mode === "live" ? "live" : "demo"} account ${acc.login} (${acc.server}).`
      : "\n\n🔌 No MT5 account connected yet. Tap Connect MT5 to link one; the password goes in the secure form, never in this chat.";
    buttons.push({ text: "🔌 Connect MT5", url: "https://ogbot.co.uk/admin/signals" });
  } else {
    // Members: copy every signal on their own MT5 account (member-copy, the Boss 2026-12-01).
    text += "\n\n📈 Copy OG B0T on your own MT5 account: send /copy (or tap 📈 Copy trading).";
    buttons.push({ text: "📈 Copy trading", url: "https://ogbot.co.uk/copy" });
  }
  return { text, link, buttons };
}
