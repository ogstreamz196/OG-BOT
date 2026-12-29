import { createFileRoute } from "@tanstack/react-router";

// Called every minute by pg_cron (see the trade_signals migration): follows
// every live Telegram trade signal (trade-signal-tracker.server.ts), checking
// again every 12 seconds through the minute.
/** The run's time budget: pg_net waits 50 seconds, so everything is done by 46. */
const WATCH_BUDGET_MS = 46_000;

export const Route = createFileRoute("/api/public/trade-signal-watch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const token = request.headers.get("x-ogbot-retry-token") ?? "";
        const engine = await import("@/lib/signal-engine.server");
        const local = engine.isLocalEngineCall(request);
        if (!local) {
          const { data: ok } = await supabaseAdmin.rpc("verify_song_retry_token", {
            p_token: token,
          });
          if (!ok) return new Response("Forbidden", { status: 403 });
          // The cloud's minute run watches the PC engine either way, so a quiet PC still gets reported
          // (the Boss, 2026-12-09: "If pc goes quiet then send me notifications on telegram og bot").
          await (await import("@/lib/engine-watchdog.server"))
            .watchEngine(supabaseAdmin)
            .catch(() => null);
          // The OG SIGNAL ENGINE on the Boss's PC is watching: stand aside until its heartbeat goes quiet.
          if (await engine.pcEngineHolds(supabaseAdmin))
            return Response.json({ ok: true, skipped: "engine_on_pc" });
        }
        const { watchSignals } = await import("@/lib/trade-signal-tracker.server");
        const { repeatWithin } = await import("@/lib/repeat-within");
        // pg_net gives up after 50 seconds: the whole run finishes inside this.
        const startedAt = Date.now();
        try {
          // A purge & reset the Boss queued from the Copy Trader B0T: it gets
          // this whole run (clearing the group takes a while), the following
          // will just carry on watching.
          const { runQueuedPurge } = await import("@/lib/purge-bot.server");
          const purge = await runQueuedPurge(supabaseAdmin).catch(() => "failed");
          if (purge !== "none") return Response.json({ ok: true, purge });
          // Every 12 seconds through the minute, so fills and profit hits go
          // out within seconds of price getting there.
          // Each pass also guards the Boss's MT5 positions: the stop is the
          // bot's own (never at Vantage), closed at market when it's hit.
          const { guardHiddenStops } = await import("@/lib/mt5-autotrade.server");
          // Signals off with nothing live (signals-off.ts): nothing to watch or follow, so those reads rest. Every
          // tenth minute still runs in full, so the last closed cards get tidied.
          const off = await import("@/lib/signals-off.server");
          const quiet = await off.signalsAreQuiet();
          const resting =
            quiet && (await off.pricesAreQuiet()) && new Date(startedAt).getUTCMinutes() % 10 !== 0;
          const idlePass = { active: 0, events: 0, mt5Open: 0, manualOpen: 0, eaOn: false };
          const passes = resting ? [idlePass] : await repeatWithin(
            async () => {
              const r = await watchSignals();
              // Closed trades leave the signals chat as soon as they're done (the Boss, 2026-12-01).
              const { tidyClosedCards } = await import("@/lib/trade-signal-tracker.server");
              await tidyClosedCards().catch(() => 0);
              await guardHiddenStops(supabaseAdmin).catch(() => 0);
              // 🎯 Aim low: the Boss's open trades lock +$1 above $3 and trail from $4.
              const { runDollarLadder } = await import("@/lib/mt5-autotrade.server");
              const mt5Open = await runDollarLadder(supabaseAdmin).catch(() => 0);
              // The Boss's own MT5 trades (placed by hand) trail the same way once in profit (2026-12-02).
              const { trailManualTrades } = await import("@/lib/manual-trades.server");
              const manualOpen = await trailManualTrades(supabaseAdmin).catch(() => 0);
              // 🤖 EA MODE (the Boss, 2026-12-11): a look for its next bitcoin entry on every pass (ea-mode.server.ts).
              const ea = await import("@/lib/ea-mode.server")
                .then((m) => m.runEaMode(supabaseAdmin))
                .catch(() => "failed");
              return { ...r, mt5Open, manualOpen, eaOn: ea !== "off" };
            },
            {
              // Every 20 seconds (was 12), and no more passes once nothing is live: less server time on
              // Lovable (the Boss, 2026-12-01: "og bot is using more credit than usual").
              everyMs: 20_000,
              // The last pass starts by 30s, leaving room for the jobs after it (WATCH_BUDGET_MS).
              lastStartMs: 30_000,
              // (Aim low keeps watching while the Boss has trades open.)
              // (EA MODE keeps watching while it's on: rapid fire needs every pass.)
              stopWhen: (r) => r.active === 0 && r.mt5Open === 0 && r.manualOpen === 0 && !r.eaOn,
            },
          );
          const events = passes.reduce((n, p) => n + p.events, 0);
          // Every 10 minutes: the Boss's trades $1 or more in profit are banked (the Boss, 2026-12-02).
          const { bankProfitsSweep } = await import("@/lib/mt5-autotrade.server");
          const banked = resting ? 0 : await bankProfitsSweep(supabaseAdmin).catch(() => 0);
          // Everything after the passes runs side by side against one deadline, so the run ends
          // inside the 50 seconds pg_net waits (they used to run one after another and timed out
          // about 40 times an hour). A job not done by then says "late" and runs again next minute.
          const { byDeadline } = await import("@/lib/run-by-deadline");
          const deadline = startedAt + WATCH_BUDGET_MS;
          const job = <T>(run: () => Promise<T>, fallback: T) =>
            byDeadline(run, deadline, fallback);
          const idleNow = events === 0;
          // The heavy jobs take turns, one a minute, so no run does them all at once (2026-12-06: about 1 run
          // in 16 was killed by the host for running out of CPU or memory, a 502). Each still checks its own
          // schedule; at most it waits a few minutes for its turn.
          const { heavyTurn, backupDue } = await import("@/lib/cron-turns");
          const turn = heavyTurn(startedAt);
          const [
            tidied,
            copyTally,
            notes,
            webhooks,
            mt5,
            testTrade,
            promo,
            spreads,
            shadows,
            stripeHub,
            microlab,
            sportsBanter,
            learning,
            filters,
            autopsy,
            backup,
            copierStatus,
            copyCard,
          ] = await Promise.all([
            // Closed trades leave the signals chat a few minutes after they close (the Boss, 2026-12-01).
            resting
              ? Promise.resolve(0)
              : job(
                  async () => (await import("@/lib/trade-signal-tracker.server")).tidyClosedCards(),
                  0,
                ),
            // The Copy Trader B0T takes over the tally as soon as it's set up.
            resting
              ? Promise.resolve("signals off")
              : job(
                  async () =>
                    (await import("@/lib/signal-chat.server")).ensureCopyTally(supabaseAdmin),
                  "failed",
                ),
            // Step-by-step notes a Claude queued for a member's Telegram.
            job(
              async () =>
                (await import("@/lib/telegram-notes.server")).sendTelegramNotes(supabaseAdmin),
              "failed",
            ),
            // Every bot's Telegram webhook, checked every 15 minutes and put right.
            job(
              async () =>
                (await import("@/lib/webhook-keeper.server")).maybeKeepWebhooks(supabaseAdmin),
              "failed",
            ),
            // The Boss's MT5 trades: fills and closes (the copy bot announces them).
            resting
              ? Promise.resolve(0)
              : job(
                  async () =>
                    (await import("@/lib/mt5-autotrade.server")).followAutoTrades(supabaseAdmin),
                  0,
                ),
            // The Boss's one-off test trade, when one was asked for.
            job(
              async () =>
                (await import("@/lib/mt5-autotrade.server")).maybeTestTrade(supabaseAdmin),
              "failed",
            ),
            // Now and then, the Boss's Vantage invite link in the signals chat.
            job(
              async () => (await import("@/lib/invite-promo.server")).maybePostPromo(supabaseAdmin),
              "failed",
            ),
            // Vantage's spread, measured each minute (learning, the guard, hits on bid and ask).
            job(
              async () => (await import("@/lib/broker-quotes.server")).recordSpreads(supabaseAdmin),
              "failed",
            ),
            // The setups that weren't sent, followed silently for the Boss's report.
            job(
              async () =>
                (await import("@/lib/signal-shadows.server")).followShadows(supabaseAdmin),
              "failed",
            ),
            // Stripe events from the OGSTREAMZ hub's shared webhook (coins, PRO,
            // store, refunds), the same handling as the direct webhook.
            job(
              async () => (await import("@/lib/stripe-hub-events.server")).drainHubStripeEvents(),
              "failed",
            ),
            // The HFT lab: every strategy and hold time scored on 1-second prices
            // at Vantage's cost. Measures only, never posts.
            turn === "microlab" && !quiet
              ? job(
                  async () =>
                    (await import("@/lib/micro-scalp.server")).maybeRunMicroLab(supabaseAdmin),
                  "failed",
                )
              : Promise.resolve("not its turn"),
            // The quiet-chat "I'm bored" message is off (the Boss, 2026-12-09: "Stop the ogbot telegram
            // sending im bored messages"). og-idle-nudge.server.ts stays for if he wants it back.
            // Cheeky banter in the Sports Guide group about games coming up / just gone.
            job(
              async () =>
                (await import("@/lib/sports-group.server")).maybeSportsGroupBanter(supabaseAdmin),
              "failed",
            ),
            // Not busy (nothing to send this minute): study past signals and learn.
            idleNow && turn === "learning"
              ? job(
                  async () =>
                    (await import("@/lib/signal-learning.server")).maybeLearn(supabaseAdmin),
                  "failed",
                )
              : Promise.resolve("busy"),
            // The filters learn too: each one switches itself off or back on per
            // market from how the setups it blocked (or let through) did.
            idleNow && turn === "filters"
              ? job(
                  async () =>
                    (await import("@/lib/signal-filter-learning.server")).maybeStudyFilters(
                      supabaseAdmin,
                    ),
                  "failed",
                )
              : Promise.resolve("busy"),
            // Why the losers lost: each stopped-out signal studied once its window
            // has played out (stop too tight, stop was the entry, gave it back, wrong way).
            idleNow && turn === "autopsy"
              ? job(
                  async () =>
                    (await import("@/lib/signal-autopsy.server")).maybeStudyLosses(supabaseAdmin),
                  "failed",
                )
              : Promise.resolve("busy"),
            // The backup: each night's changes copied to the OGSTREAMZ hub for the 03:17 R2 copy.
            // Once a night, 02:00-02:59 UTC (was live; the Boss chose the nightly Cloudflare copy only, 2026-12-06).
            backupDue(startedAt)
              ? job(
                  async () =>
                    (await import("@/lib/hub-backup.server")).backupToHub(supabaseAdmin, deadline),
                  "failed",
                )
              : Promise.resolve("not due"),
            // Members' pinned bot status in the Copy Trader B0T: kept up to date when a bot stops.
            job(
              async () =>
                (await import("@/lib/copier-keys.server")).sweepCopierStatus(supabaseAdmin),
              0,
            ),
            // The Boss's Copy Trader B0T card, re-drawn about once a minute (live balance, per-strategy counter).
            job(
              async () =>
                (await import("@/lib/copy-card-live.server")).refreshCopyCard(supabaseAdmin),
              "failed",
            ),
          ]);
          return Response.json({
            ok: true,
            passes: passes.length,
            events,
            tidied,
            banked,
            active: passes.at(-1)?.active ?? 0,
            copyTally,
            notes,
            webhooks,
            mt5,
            testTrade,
            promo,
            sportsBanter,
            learning,
            filters,
            spreads,
            shadows,
            microlab,
            stripeHub,
            autopsy,
            backup,
            copierStatus,
            copyCard,
          });
        } catch (e) {
          console.error("[signals] watch failed", e);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
