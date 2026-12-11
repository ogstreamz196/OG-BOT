// 🤖 EA MODE on the Boss's account (ea-mode.ts has the rules). runEaMode looks for an entry on every watch pass
// (every 20 seconds, on the Boss's PC while the OG SIGNAL ENGINE runs, the cloud only as its fallback) and places it
// through placeAutoTrade, so every account rule still applies: the balance floor, the stop and take profit at Vantage,
// the copy bot's announcements and the $30 loss cap. manageEaTrades runs in followAutoTrades for its open trades.
// Its trades are tagged strategy "ea" (the copy card's per-strategy counter). No brakes of its own (the Boss, 2026-12-11:
// "only brake applies when balance goes low"): the balance floor in placeAutoTrade is the only one. Never throws.
import {
  EA_FRAME_MS,
  EA_MARKET,
  EA_TREND_FRAME_MS,
  atrSeries,
  closedBars,
  eaLevels,
  eaManage,
  eaSignal,
  emaSeries,
  entryWindowOpen,
  nextSpreadAvg,
  riskFromSetupKey,
  spreadSpiking,
  type Bar,
} from "./ea-mode";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;
const MT5_TABLE = "mt5_trades";
const DONE = new Set(["TRADE_RETCODE_DONE", "TRADE_RETCODE_PLACED", "TRADE_RETCODE_DONE_PARTIAL"]);

// The running spread average and the last bar traded live in this process (the PC engine runs for days).
type EaMemory = { spreadAvg?: number; lastBar?: number };
const mem = (): EaMemory => ((globalThis as { __ogEa?: EaMemory }).__ogEa ??= {});

/** Bitcoin bars for one chart: Vantage's own (the PC's MT5 first), else the signal engine's feeds. */
async function bars(interval: "5m" | "15m", limit: number): Promise<Bar[]> {
  const { cached } = await import("./server-cache");
  return cached(`ea-bars:${interval}`, 15_000, async () => {
    const { brokerCandles } = await import("./broker-candles.server");
    const { brokerSymbol } = await import("./mt5-autotrade.server");
    const cs = await brokerCandles(brokerSymbol(EA_MARKET), interval, limit).catch(() => []);
    if (cs.length >= 60) return cs.map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c }));
    const { parseInstrument } = await import("./trade-signal");
    const { candles } = await import("./trade-signal-context.server");
    const inst = parseInstrument(EA_MARKET);
    if (!inst) return [];
    const { data } = await candles(inst, interval);
    return data.slice(-limit).map((c) => ({ t: c.t, o: c.o, h: c.h, l: c.l, c: c.c }));
  });
}

/** One look for an EA entry. Returns what happened, in a few words. */
export async function runEaMode(admin: Admin, now = Date.now()): Promise<string> {
  try {
    const mt5 = await import("./mt5-autotrade.server");
    if (!(await mt5.eaModeOn(admin))) return "off";
    const { brokerQuote } = await import("./broker-quotes.server");
    const q = await brokerQuote(EA_MARKET);
    if (!q || !(q.bid > 0) || !(q.ask >= q.bid)) return "no Vantage price";
    const m = mem();
    const spread = q.ask - q.bid;
    const spiking = spreadSpiking(spread, m.spreadAvg);
    m.spreadAvg = nextSpreadAvg(m.spreadAvg, spread);
    const m5 = closedBars(await bars("5m", 200), EA_FRAME_MS, now);
    const last = m5[m5.length - 1];
    if (!last || !entryWindowOpen(last.t, now)) return "waiting for the next bar";
    if (m.lastBar === last.t) return "this bar is done";
    if (spiking) return "the spread is spiking";
    const m15 = closedBars(await bars("15m", 150), EA_TREND_FRAME_MS, now);
    const sig = eaSignal(m5, m15, spread);
    if ("skip" in sig) {
      m.lastBar = last.t;
      return sig.skip;
    }
    const lv = eaLevels(sig, q, 2);
    if (!lv) {
      m.lastBar = last.t;
      return "the target is too close for the spread";
    }
    m.lastBar = last.t;
    const res = await mt5.placeAutoTrade(admin, {
      market: EA_MARKET,
      label: `Bitcoin EA ${sig.setup}`,
      feeds: { ea: true, setup: `ea_${sig.setup}` } as never,
      style: "scalp",
      timeframe: "5m",
      direction: sig.direction,
      entry: lv.entry,
      entryType: "market",
      stop: lv.stop,
      targets: [lv.tp, lv.tp, lv.tp],
      confidencePct: 75,
      quality: "Clean",
      decimals: 2,
      pip: null,
      expiresAt: new Date(now + EA_FRAME_MS).toISOString(),
    });
    return `${sig.direction.toLowerCase()} ${sig.setup}: ${res}`;
  } catch (e) {
    console.warn("[ea] run failed", e instanceof Error ? e.message : "error");
    return "failed";
  }
}

type Trade = {
  id: string;
  setup_key: string;
  direction: "BUY" | "SELL";
  entry: number;
  stop_loss: number;
  take_profit: number;
  ticket: string | null;
  status: string;
  opened_at: string | null;
  strategy?: string | null;
};
type Position = { id: string };

/** EA MODE's own exits on its open trades: early cut and time stop at market, breakeven and the trail at Vantage. */
export async function manageEaTrades(
  admin: Admin,
  trades: Trade[],
  positions: Position[],
  now = Date.now(),
): Promise<number> {
  const live = new Set(positions.map((p) => String(p.id)));
  const mine = trades.filter(
    (t) =>
      t.strategy === "ea" && t.status === "open" && t.ticket && live.has(t.ticket) && t.opened_at,
  );
  if (!mine.length) return 0;
  const { brokerQuote } = await import("./broker-quotes.server");
  const q = await brokerQuote(EA_MARKET);
  if (!q || !(q.bid > 0)) return 0;
  const m5 = closedBars(await bars("5m", 200), EA_FRAME_MS, now);
  if (m5.length < 30) return 0;
  const closes = m5.map((b) => b.c);
  const bar = {
    close: closes[closes.length - 1],
    ema: emaSeries(closes, 21)[closes.length - 1],
    atr: atrSeries(m5, 14)[m5.length - 1],
  };
  const spiking = spreadSpiking(q.ask - q.bid, mem().spreadAvg);
  const { metaApi } = await import("./mt5-autotrade.server");
  let acted = 0;
  for (const t of mine) {
    const risk = riskFromSetupKey(t.setup_key) ?? Math.abs(Number(t.entry) - Number(t.stop_loss));
    const act = eaManage(
      {
        direction: t.direction,
        entry: Number(t.entry),
        stop: Number(t.stop_loss),
        risk,
        openedAt: Date.parse(t.opened_at as string),
      },
      q,
      bar,
      now,
      spiking,
    );
    if (!act) continue;
    const iso = new Date(now).toISOString();
    if ("close" in act) {
      const r = await metaApi<{ stringCode?: string }>("/trade", {
        method: "POST",
        body: { actionType: "POSITION_CLOSE_ID", positionId: t.ticket },
      });
      if (r.ok && DONE.has(r.data?.stringCode ?? "")) {
        acted++;
        await admin
          .from(MT5_TABLE)
          .update({ error: `EA ${act.close}`, updated_at: iso })
          .eq("id", t.id);
      }
      continue;
    }
    const sl = Math.round(act.stop * 100) / 100;
    const r = await metaApi<{ stringCode?: string }>("/trade", {
      method: "POST",
      body: {
        actionType: "POSITION_MODIFY",
        positionId: t.ticket,
        stopLoss: sl,
        takeProfit: Number(t.take_profit),
      },
    });
    if (r.ok && DONE.has(r.data?.stringCode ?? "")) {
      acted++;
      t.stop_loss = sl;
      await admin.from(MT5_TABLE).update({ stop_loss: sl, updated_at: iso }).eq("id", t.id);
    }
  }
  return acted;
}
