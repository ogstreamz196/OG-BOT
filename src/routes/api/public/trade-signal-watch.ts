import { createFileRoute } from "@tanstack/react-router";

// Called every minute by pg_cron (see the trade_signals migration): follows
// every live Telegram trade signal (trade-signal-tracker.server.ts), checking
// again every 12 seconds through the minute.
export const Route = createFileRoute("/api/public/trade-signal-watch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const token = request.headers.get("x-ogbot-retry-token") ?? "";
        const { data: ok } = await supabaseAdmin.rpc("verify_song_retry_token", { p_token: token });
        if (!ok) return new Response("Forbidden", { status: 403 });
        const { watchSignals } = await import("@/lib/trade-signal-tracker.server");
        const { repeatWithin } = await import("@/lib/repeat-within");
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
          const passes = await repeatWithin(
            async () => {
              const r = await watchSignals();
              // Closed trades leave the signals chat as soon as they're done (the Boss, 2026-12-01).
              const { tidyClosedCards } = await import("@/lib/trade-signal-tracker.server");
              await tidyClosedCards().catch(() => 0);
              await guardHiddenStops(supabaseAdmin).catch(() => 0);
              return r;
            },
            {
              everyMs: 12_000,
              lastStartMs: 36_000,
            },
          );
          const events = passes.reduce((n, p) => n + p.events, 0);
          // Closed trades leave the signals chat a few minutes after they close (the Boss, 2026-12-01).
          const { tidyClosedCards } = await import("@/lib/trade-signal-tracker.server");
          const tidied = await tidyClosedCards();
          // The Copy Trader B0T takes over the tally as soon as it's set up.
          const { ensureCopyTally } = await import("@/lib/signal-chat.server");
          const copyTally = await ensureCopyTally(supabaseAdmin);
          // Step-by-step notes a Claude queued for a member's Telegram.
          const { sendTelegramNotes } = await import("@/lib/telegram-notes.server");
          const notes = await sendTelegramNotes(supabaseAdmin);
          // Every bot's Telegram webhook, checked every 15 minutes and put right.
          const { maybeKeepWebhooks } = await import("@/lib/webhook-keeper.server");
          const webhooks = await maybeKeepWebhooks(supabaseAdmin);
          // The Boss's MT5 trades: fills and closes (the copy bot announces them).
          const { followAutoTrades } = await import("@/lib/mt5-autotrade.server");
          const mt5 = await followAutoTrades(supabaseAdmin);
          // The Boss's one-off test trade, when one was asked for.
          const { maybeTestTrade } = await import("@/lib/mt5-autotrade.server");
          const testTrade = await maybeTestTrade(supabaseAdmin).catch(() => "failed");
          // Now and then, the Boss's Vantage invite link in the signals chat.
          const { maybePostPromo } = await import("@/lib/invite-promo.server");
          const promo = await maybePostPromo(supabaseAdmin);
          // Vantage's spread, measured each minute (learning, the guard, hits on bid and ask).
          const { recordSpreads } = await import("@/lib/broker-quotes.server");
          const spreads = await recordSpreads(supabaseAdmin);
          // The setups that weren't sent, followed silently for the Boss's report.
          const { followShadows } = await import("@/lib/signal-shadows.server");
          const shadows = await followShadows(supabaseAdmin);
          // Stripe events from the OGSTREAMZ hub's shared webhook (coins, PRO,
          // store, refunds), the same handling as the direct webhook.
          const { drainHubStripeEvents } = await import("@/lib/stripe-hub-events.server");
          const stripeHub = await drainHubStripeEvents();
          // The HFT lab: every strategy and hold time scored on 1-second prices
          // at Vantage's cost. Measures only, never posts.
          const { maybeRunMicroLab } = await import("@/lib/micro-scalp.server");
          const microlab = await maybeRunMicroLab(supabaseAdmin);
          // Signals chat quiet for an hour: OG B0T says it's bored, with a gold or BTC fact.
          const { maybeSignalsChatNudge } = await import("@/lib/og-idle-nudge.server");
          const idle = await maybeSignalsChatNudge(supabaseAdmin);
          // Cheeky banter in the Sports Guide group about games coming up / just gone.
          const { maybeSportsGroupBanter } = await import("@/lib/sports-group.server");
          const sportsBanter = await maybeSportsGroupBanter(supabaseAdmin);
          // Not busy (nothing to send this minute): study past signals and learn.
          const { maybeLearn } = await import("@/lib/signal-learning.server");
          const learning = events === 0 ? await maybeLearn(supabaseAdmin) : "busy";
          // The filters learn too: each one switches itself off or back on per
          // market from how the setups it blocked (or let through) did.
          const { maybeStudyFilters } = await import("@/lib/signal-filter-learning.server");
          const filters = events === 0 ? await maybeStudyFilters(supabaseAdmin) : "busy";
          // Why the losers lost: each stopped-out signal studied once its window
          // has played out (stop too tight, stop was the entry, gave it back, wrong way).
          const { maybeStudyLosses } = await import("@/lib/signal-autopsy.server");
          const autopsy = events === 0 ? await maybeStudyLosses(supabaseAdmin) : "busy";
          return Response.json({
            ok: true,
            passes: passes.length,
            events,
            tidied,
            active: passes.at(-1)?.active ?? 0,
            copyTally,
            notes,
            webhooks,
            mt5,
            testTrade,
            promo,
            idle,
            sportsBanter,
            learning,
            filters,
            spreads,
            shadows,
            microlab,
            stripeHub,
            autopsy,
          });
        } catch (e) {
          console.error("[signals] watch failed", e);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
