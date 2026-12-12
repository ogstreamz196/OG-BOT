// The shared signal-scan deps, used by the minute cron route
// (src/routes/api/public/signal-scan.ts) and the Boss's manual "send a signal
// now" button (signal-send.functions.ts). Pulling the deps out here means both
// post through the exact same path — same gate, concurrency, desk confirm,
// tracking and MT5/copy follow — so a hand-triggered signal is posted and
// followed identically to an automatic one. Server only.
import type { ScanDeps } from "./signal-broadcast.server";

// Admin is `any` in signal-broadcast.server (the service-role client).
type Admin = any;

/**
 * Build the full set of scan deps (everything scanAndBroadcast / the desk / the
 * random poster need). `chatId` is the signals chat (null when not set up).
 * `startedAt` bounds how long the AI desk may be asked, as in the cron.
 */
/**
 * How long into a run the AI desk may still be asked: an answer takes up to
 * ~15 seconds and the cron gives a run 50, so 28 leaves room. Setups found
 * later wait for the next run (noted as "desk_late" in the scan log).
 */
export const DESK_WINDOW_MS = 28_000;

export async function buildScanDeps(
  admin: Admin,
  opts: { chatId: number | null; startedAt: number },
) {
  const { chatId, startedAt } = opts;
  const sc = await import("./signal-chat.server");
  const { buildTradeSignal, deskRead, economicCalendar } =
    await import("./trade-signal-context.server");
  const { recordShadow } = await import("./signal-shadows.server");
  const { takeDeskRun } = await import("./signal-ai-budget.server");
  const { alertBar } = await import("./signal-alert-bar.server");
  const { deskConfirmer } = await import("./signal-broadcast.server");
  const { postToSignalsChannel } = await import("./signal-broadcast.server");

  type SignalPlan = import("./trade-signal-context.server").SignalPlan;

  // The Boss's MT5 trade for an alert (started with the post: postOnce).
  const trade: NonNullable<ScanDeps["trade"]> = async (signal) => {
    if (!signal.plan || chatId === null) return;
    const { placeAutoTrade } = await import("./mt5-autotrade.server");
    const result = await placeAutoTrade(admin, signal.plan as SignalPlan);
    // Members copying on their own MT5 accounts get the same signal (member-copy.server.ts).
    const { copyToMembers } = await import("./member-copy.server");
    await copyToMembers(admin, signal.plan as SignalPlan).catch(() => 0);
    return result;
  };
  const follow: NonNullable<ScanDeps["follow"]> = async (signal, messageId, card) => {
    if (!signal.plan || chatId === null) return;
    // Backstop for posts that don't start the trade themselves (manual
    // trades): first thing, before the bookkeeping. A setup already traded
    // with its post is skipped (mt5_trades.setup_key is unique).
    const placing = trade(signal).catch(() => undefined);
    const { alertTiming } = await import("./signal-timing.server");
    const timing = await alertTiming(signal, Date.now()).catch(() => null);
    if (timing) signal.plan.feeds = { ...(signal.plan.feeds ?? {}), timing };
    await sc.clearOlderPair(admin, chatId, signal.plan.market, messageId);
    await sc.trackSignalMessage(admin, chatId, messageId, signal.plan.market, "card");
    await sc.refreshScore(admin, chatId);
    await placing;
    // The Boss's own MT5 trades: left alone since 2026-12-04 (MANUAL_REVIEW_ON false in manual-trades.server.ts;
    // only 🛡 Meta trade SL trails their stops).
    const { reviewManualOnSignal } = await import("./manual-trades.server");
    const plan = signal.plan as SignalPlan;
    await reviewManualOnSignal(admin, {
      market: plan.market,
      direction: plan.direction as "BUY" | "SELL",
      entry: Number(plan.entry),
      stop: Number(plan.stop),
    }).catch(() => "failed");
    const { data: owner } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle();
    if (!owner) return;
    const { recordSignal } = await import("./trade-signal-tracker.server");
    await recordSignal({
      userId: owner.user_id,
      chatId,
      messageId,
      card,
      plan: signal.plan as SignalPlan,
      senderWorker: "trade",
    });
  };

  const budgeted = async (ask: string, onlyWithSignal: boolean) => {
    const s = await buildTradeSignal(ask);
    if (onlyWithSignal && !s.plan) return { signal: s, desk: null };
    if (!(await takeDeskRun(admin))) return { signal: s, desk: null };
    return deskRead(ask, { onlyWithSignal });
  };

  const paper: NonNullable<ScanDeps["paper"]> = async (s) => {
    const pa = await import("./paper-account.server");
    const state = await pa.paperState(admin);
    if (!state || !s.plan || !s.summary) return s;
    const balance = await pa.paperBalance(admin, state);
    const big = pa.bigOne({
      confidencePct: s.plan.confidencePct,
      timeframe: s.summary.timeframe,
      desk: String(s.plan.feeds?.desk ?? ""),
    });
    const learned = await pa.lotInputs(admin, state, s.plan.market, s.plan.confidencePct);
    const chosen = pa.chooseLot({
      market: s.plan.market,
      entry: s.plan.entry,
      stop: s.summary.stop,
      balance,
      confidencePct: s.plan.confidencePct,
      big,
      ...learned,
    });
    // The test account trades what the Boss's copier would (its lot rule,
    // paused / market off / max open), so the signals group shows the real
    // account (copy-mirror.server.ts). The bot's own lot is kept as botLots.
    const { mirrorCopier } = await import("./copy-mirror.server");
    const mirrored = await mirrorCopier(admin, {
      market: s.plan.market,
      botLots: chosen.lots,
      confidence: s.plan.confidencePct,
      balance,
      entry: s.plan.entry,
      stop: s.summary.stop,
    });
    const lots = mirrored.lots;
    const why = mirrored.why ?? chosen.why;
    const { CARD_LOT } = await import("./trade-bias");
    return {
      ...s,
      reply: [
        pa.rescaleCardMoney(s.reply, CARD_LOT, lots > 0 ? lots : chosen.lots),
        ...pa.paperLines(balance, lots, why),
      ].join("\n"),
      plan: {
        ...s.plan,
        feeds: {
          ...(s.plan.feeds ?? {}),
          paper: { lots, botLots: chosen.lots, balance, why },
        },
      },
    };
  };

  // The accuracy half only: a market/session whose record is losing is held back from trading too.
  // Autopilot trades everything this lets through (signal-broadcast.server.ts); the posting throttle
  // below never blocks a trade, only a group card.
  const tradeGate: NonNullable<ScanDeps["tradeGate"]> = async (s) => {
    if (!s.plan || !s.summary) return null;
    const { heldBySession } = await import("./market-record");
    const { loadRecords } = await import("./market-record.server");
    return heldBySession(await loadRecords(), s.plan.market) ?? null;
  };

  const gate: NonNullable<ScanDeps["gate"]> = async (s) => {
    if (!s.plan || !s.summary) return null;
    // Signal plan step 5: a market that loses in this trading session (its record on the PC, checked on the
    // newest trades too) is held back in that session.
    {
      const why = await tradeGate(s);
      if (why) return why;
    }
    const pa = await import("./paper-account.server");
    const rnd = await import("./signal-random.server");
    const { postDecision } = await import("./signal-gate");
    const { engineConfig } = await import("./engine-config.server");
    const cfg = await engineConfig();
    const state = await pa.paperState(admin);
    const learned = await pa.lotInputs(
      admin,
      state ?? { start: 0, startedAt: new Date().toISOString() },
      s.plan.market,
      s.plan.confidencePct,
    );
    const stats = await rnd.signalStats(admin);
    const strategy = rnd.strategyOf(s.plan.feeds ?? null);
    const chart = s.summary.timeframe.toLowerCase() as import("./signal-random.server").RandomFrame;
    const { data: lastPost } = await admin
      .from("trade_signals")
      .select("created_at")
      .eq("sender_worker", "trade")
      .order("created_at", { ascending: false })
      .limit(1);
    const lastAt = Date.parse(
      (lastPost as { created_at?: string }[] | null)?.[0]?.created_at ?? "",
    );
    const d = postDecision(
      {
        confidencePct: s.plan.confidencePct,
        ...learned,
        minutesSinceLastPost: Number.isFinite(lastAt) ? (Date.now() - lastAt) / 60_000 : null,
        strategy: stats.strategies[strategy],
        chart: stats.frames[chart],
        strategyName: rnd.STRATEGY_NAMES[strategy],
        chartName: `${s.summary.timeframe} chart`,
      },
      // A hedge (Boss switch on) has its own floor: counter-trend reversals
      // score lower by design. The losing-record checks still apply.
      s.plan.feeds?.hedge || s.plan.feeds?.reversal
        ? {
            ...cfg.gate,
            minConfidence: Math.min(
              cfg.gate.minConfidence,
              (await import("./signal-broadcast.server")).HEDGE_MIN_CONFIDENCE,
            ),
          }
        : cfg.gate,
    );
    return d.post ? null : d.why;
  };

  const shadow: NonNullable<ScanDeps["shadow"]> = (s, why) => recordShadow(admin, s.summary, why);

  // Autopilot (the Boss, 2026-12-12: "Let my pc actively scan for set ups and initiate it"): the PC trades
  // every accuracy-passing setup it finds, not just the ones good enough to post. The copy card switch
  // (copy.settings autopilot); default on. The balance floor, the $30 cap and the per-strategy bench inside
  // placeAutoTrade are the brakes.
  const autopilot = await (async () => {
    try {
      const { data } = await admin
        .from("site_content")
        .select("value")
        .eq("key", "copy.settings")
        .maybeSingle();
      const { copySettings, autopilotOn } = await import("./copy-feed");
      // On unless the Boss turned it off (the default the Boss asked for).
      return autopilotOn(copySettings((data as { value?: string } | null)?.value));
    } catch {
      return true;
    }
  })();

  const confirm = deskConfirmer(admin, (ask) => budgeted(ask, false), {
    now: Date.now,
    askUntil: startedAt + DESK_WINDOW_MS,
    onVeto: (s) => recordShadow(admin, s.summary, "desk_no"),
    skipDesk: async (market) => {
      const { relaxedFilters } = await import("./signal-filter-learning.server");
      return (await relaxedFilters(market)).has("desk_no");
    },
  });

  return {
    build: buildTradeSignal,
    read: (ask: string) => budgeted(ask, true),
    news: economicCalendar,
    alertBar: (market: string) => alertBar(admin, market),
    post: postToSignalsChannel,
    follow,
    trade,
    // The trading strategy (trade-strategy.ts): bitcoin only 15m/1h.
    strategyBlocks: (await import("./trade-strategy")).strategyBlocks,
    confirm,
    paper,
    gate,
    tradeGate,
    autopilot,
    shadow,
    now: Date.now,
  };
}

const PAIR: Record<string, import("@/lib/telegram-signals").SignalPair> = {
  BTCUSD: "BTC",
  XAUUSD: "XAU",
};

/**
 * Boss: send a real signal for one market now, through the exact live path
 * (same gate, concurrency, desk confirm, tracking and MT5/copy follow as the
 * minute cron). Tries a few scalp frames in turn and stops at the first post;
 * if nothing passes the gate right now it posts nothing and says so.
 */
export async function runManualScan(
  admin: Admin,
  opts: { market: string; frames?: import("@/lib/telegram-signals").SignalTimeframe[] },
): Promise<{ ok: boolean; posted: string[]; checked: number; reason?: string }> {
  const pair = PAIR[opts.market];
  if (!pair) return { ok: false, posted: [], checked: 0, reason: "unknown_market" };
  const { scanAndBroadcast, signalsChannelReady } = await import("./signal-broadcast.server");
  if (!signalsChannelReady())
    return { ok: false, posted: [], checked: 0, reason: "not_configured" };
  const sc = await import("./signal-chat.server");
  const chatId = await sc.signalsChatId();
  // Golden rule: never post into a group OG B0T isn't in (channels are fine).
  if (chatId !== null) {
    const { managedGroup } = await import("./telegram-worker.server");
    const group = await managedGroup(admin, chatId);
    if (group && group.chat_type !== "channel" && !group.og_bot_present)
      return { ok: false, posted: [], checked: 0, reason: "gaffer_not_in_group" };
  }
  const deps = await buildScanDeps(admin, { chatId, startedAt: Date.now() });
  const frames = opts.frames ?? ["5m", "15m", "1h"];
  let checked = 0;
  for (const frame of frames) {
    const res = await scanAndBroadcast(admin, { ...deps, frames: [frame], markets: [pair] });
    checked += res.checked;
    if (res.posted.length) return { ok: true, posted: res.posted, checked };
  }
  return { ok: true, posted: [], checked };
}
