// Builds the live stream page's data (live-board.ts). Reads only: candles from the Boss's MT5 on the PC
// (broker-candles.server.ts), the account's orders and results from mt5_trades, the bot's 15-minute read for
// the bias. Every piece is cached so a stream left open all day costs almost nothing, and a missing piece
// shows as "—" instead of breaking the page.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  LIVE_MARKETS,
  LIVE_TELEGRAM_DEFAULT,
  biasOf,
  pctOf,
  ukDayStart,
  type LiveBias,
  type LiveBoard,
  type LiveCandle,
  type LiveMarket,
  type LiveOrder,
  type LiveResult,
} from "./live-board";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = SupabaseClient<any, any, any>;

/** 1-minute candles shown per chart (two hours). */
const CANDLES = 120;

type TradeRow = {
  market: string;
  direction: "BUY" | "SELL";
  entry: number | string | null;
  stop_loss: number | string | null;
  take_profit: number | string | null;
  status: string;
  flood: boolean | null;
  profit: number | string | null;
  closed_at: string | null;
};

const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) && n !== 0 ? n : null;
};

async function readCandles(code: string): Promise<LiveCandle[]> {
  const { cached } = await import("./server-cache");
  return cached(`live-candles:${code}`, 10_000, async () => {
    const { brokerCandles } = await import("./broker-candles.server");
    const { brokerSymbol } = await import("./mt5-autotrade.server");
    const cs = await brokerCandles(brokerSymbol(code), "1m", CANDLES).catch(() => []);
    if (cs.length) return cs.map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c }));
    // The PC or the broker had nothing (gold showed "Waiting for prices" on the first run): the signal
    // engine's own price feeds, the same ones the bias reads.
    try {
      const { parseInstrument } = await import("./trade-signal");
      const { candles } = await import("./trade-signal-context.server");
      const inst = parseInstrument(code);
      if (!inst) return [];
      const { data } = await candles(inst, "1m");
      return data.slice(-CANDLES).map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c }));
    } catch {
      return [];
    }
  });
}

async function readBias(code: string): Promise<LiveBias | null> {
  const { cached } = await import("./server-cache");
  return cached(`live-bias:${code}`, 120_000, async () => {
    try {
      const { buildTradeSignal } = await import("./trade-signal-context.server");
      const res = await buildTradeSignal(`${code} signal 15m`);
      return res.summary ? biasOf(res.summary) : null;
    } catch {
      return null;
    }
  });
}

async function readSetting(admin: Admin, key: string): Promise<string | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  return ((data as { value?: string } | null)?.value ?? null) || null;
}

async function readAccount(admin: Admin, now: number) {
  const week = new Date(now - 7 * 86_400_000).toISOString();
  const [{ data: live }, { data: closed }, balRaw, startRaw] = await Promise.all([
    admin
      .from("mt5_trades")
      .select("market,direction,entry,stop_loss,take_profit,status,flood,profit,closed_at")
      .in("status", ["open", "pending"])
      .limit(200),
    admin
      .from("mt5_trades")
      .select("market,direction,entry,stop_loss,take_profit,status,flood,profit,closed_at")
      .eq("status", "closed")
      .gte("closed_at", week)
      .order("closed_at", { ascending: false })
      .limit(500),
    readSetting(admin, "mt5.balance.last"),
    readSetting(admin, "mt5.growthStart"),
  ]);
  let balance: number | null = null;
  try {
    balance = num((JSON.parse(balRaw ?? "null") as { balance?: number } | null)?.balance);
  } catch {
    balance = null;
  }
  const start = num(startRaw);
  const open = (live ?? []) as TradeRow[];
  const done = ((closed ?? []) as TradeRow[]).filter((t) => num(t.profit) != null);
  const dayStart = ukDayStart(now);
  const today = done.filter((t) => t.closed_at && Date.parse(t.closed_at) >= dayStart);
  const todayProfit = today.reduce((a, t) => a + (num(t.profit) ?? 0), 0);
  const won = done.filter((t) => (num(t.profit) ?? 0) > 0).length;
  const gross = (sign: 1 | -1) =>
    done.reduce((a, t) => a + Math.max(0, sign * (num(t.profit) ?? 0)), 0);
  // No losing trades yet: nothing to divide by, so it shows "—" rather than an endless number.
  const profitFactor = gross(-1) > 0 ? gross(1) / gross(-1) : null;
  // Each recent result as a % of the balance at the time, walking back from today's balance.
  const recent: LiveResult[] = [];
  let bal = balance;
  for (const t of done.slice(0, 8)) {
    const p = num(t.profit) ?? 0;
    const before = bal != null ? bal - p : null;
    recent.push({
      market: t.market,
      direction: t.direction,
      pct: before ? pctOf(p, before) : 0,
      at: t.closed_at ?? new Date(now).toISOString(),
    });
    bal = before;
  }
  return {
    open,
    account: {
      growthPct: balance != null && start ? (balance / start - 1) * 100 : null,
      todayPct: balance != null && balance - todayProfit > 0 ? pctOf(todayProfit, balance - todayProfit) : null,
      winRatePct: done.length ? (won / done.length) * 100 : null,
      profitFactor,
      closed7d: done.length,
      open: open.filter((t) => t.status === "open").length,
      pending: open.filter((t) => t.status === "pending").length,
    },
    recent: balance != null ? recent : [],
  };
}

async function readNext(now: number): Promise<string | null> {
  try {
    const { signalEta } = await import("./signal-eta.server");
    const eta = await signalEta(null, 15, now);
    return eta ? new Date(now + eta.mid * 60_000).toISOString() : null;
  } catch {
    return null;
  }
}

async function readTelegram(admin: Admin): Promise<LiveBoard["telegram"]> {
  // The Boss can point the stream at any channel: site_content `live.telegram` = {"url","name"} or a link.
  const raw = await readSetting(admin, "live.telegram").catch(() => null);
  if (!raw) return LIVE_TELEGRAM_DEFAULT;
  try {
    const v = JSON.parse(raw) as { url?: string; name?: string };
    if (v.url && /^https:\/\/t\.me\//.test(v.url)) return { url: v.url, name: v.name || v.url.replace("https://", "") };
  } catch {
    if (/^https:\/\/t\.me\//.test(raw.trim())) return { url: raw.trim(), name: raw.trim().replace("https://", "") };
  }
  return LIVE_TELEGRAM_DEFAULT;
}

export async function loadLiveBoard(admin: Admin, now = Date.now()): Promise<LiveBoard> {
  const spreads = await (async () => {
    const { cached } = await import("./server-cache");
    return cached("live-spreads", 30_000, async () => {
      const { currentSpreads } = await import("./mt5-autotrade.server");
      return currentSpreads(admin).catch(() => ({}) as Record<string, number>);
    });
  })().catch(() => ({}) as Record<string, number>);
  const [acct, nextSignalAt, telegram, ...per] = await Promise.all([
    readAccount(admin, now).catch(() => null),
    readNext(now),
    readTelegram(admin).catch(() => LIVE_TELEGRAM_DEFAULT),
    ...LIVE_MARKETS.map((m) => Promise.all([readCandles(m.code).catch(() => []), readBias(m.code)])),
  ]);
  const markets: LiveMarket[] = LIVE_MARKETS.map((m, i) => {
    const [candles, bias] = per[i] as [LiveCandle[], LiveBias | null];
    const last = candles[candles.length - 1]?.c ?? null;
    const first = candles[0]?.o ?? null;
    const orders: LiveOrder[] = (acct?.open ?? [])
      .filter((t) => t.market === m.code && num(t.entry) != null)
      .map((t) => ({
        direction: t.direction,
        entry: num(t.entry) as number,
        stop: num(t.stop_loss),
        tp: num(t.take_profit),
        status: t.status === "open" ? "open" : "pending",
        flood: !!t.flood,
      }));
    return {
      code: m.code,
      label: m.label,
      pair: m.pair,
      decimals: m.decimals,
      price: last,
      spread: Number(spreads[m.code]) > 0 ? Number(spreads[m.code]) : null,
      changePct: last != null && first ? (last / first - 1) * 100 : null,
      candles,
      orders,
      bias,
    };
  });
  return {
    at: new Date(now).toISOString(),
    markets,
    account: acct?.account ?? {
      growthPct: null,
      todayPct: null,
      winRatePct: null,
      profitFactor: null,
      closed7d: 0,
      open: 0,
      pending: 0,
    },
    recent: acct?.recent ?? [],
    nextSignalAt,
    telegram,
  };
}
