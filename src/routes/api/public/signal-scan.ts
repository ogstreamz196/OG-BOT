import { createFileRoute } from "@tanstack/react-router";

// Called every minute by pg_cron (see the signal_broadcasts migration), and
// scanning again every 10 seconds through the minute: posts any top gold or
// bitcoin scalp to the signals channel, plus the hourly AI desk scout
// (signal-broadcast.server.ts). A {"ping": true} body posts a test line instead,
// and {"score": true} posts the OG Trade Bot's results.
const PING_TEXT =
  "🏓 Ping test from OG B0T signals. If you can read this, the signals bot can post here. " +
  "Scalp alerts will land in this channel.";

/** pg_net waits 50 seconds: the steps get until 34s, the flood fill until 44s, the last scan pass starts by 30s. */
const SCAN_STEPS_MS = 34_000;
const SCAN_BUDGET_MS = 44_000;
const SCAN_LAST_PASS_MS = 0; // one main pass per call (was 30_000: two passes, 2026-12-06)

export const Route = createFileRoute("/api/public/signal-scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const token = request.headers.get("x-ogbot-retry-token") ?? "";
        // The OG SIGNAL ENGINE on the Boss's PC runs this same handler itself (signal-engine.server.ts).
        const engine = await import("@/lib/signal-engine.server");
        const local = engine.isLocalEngineCall(request);
        if (!local) {
          const { data: ok } = await supabaseAdmin.rpc("verify_song_retry_token", {
            p_token: token,
          });
          if (!ok) return new Response("Forbidden", { status: 403 });
        }
        const {
          scanAndBroadcast,
          maybeDeskScout,
          maybeRandomSignal,
          maybeHedgeSignal,
          maybeRangeHedge,
          maybeAlongside,
          maybeTrendTight,
          maybeHourlySignal,
          maybeReversalSignal,
          maybeHoldSignal,
          postToSignalsChannel,
          signalsChannelReady,
        } = await import("@/lib/signal-broadcast.server");
        // Every setup's fate this run, for the scan log (the switchboard's status).
        const { saveScanRun } = await import("@/lib/signal-scan-log.server");
        const notes: import("@/lib/signal-scan-log").ScanNote[] = [];
        const note = (n: import("@/lib/signal-scan-log").ScanNote) => void notes.push(n);
        // Not set up yet: don't spend time building signals nobody will see.
        if (!signalsChannelReady()) {
          await saveScanRun(supabaseAdmin, [], "the signals channel isn't set up");
          return Response.json({ ok: true, skipped: "not_configured" });
        }
        // Golden rule: if the target is a group OG B0T isn't in, the trade
        // bot doesn't post there (channels aren't groups, so they're fine).
        // Saved as digits or an @name: either way, the chat's numeric id.
        const sc = await import("@/lib/signal-chat.server");
        const chatId = await sc.signalsChatId();
        if (chatId !== null) {
          const { managedGroup } = await import("@/lib/telegram-worker.server");
          const group = await managedGroup(supabaseAdmin, chatId);
          if (group && group.chat_type !== "channel" && !group.og_bot_present) {
            await saveScanRun(supabaseAdmin, [], "OG B0T isn't in the signals group");
            return Response.json({ ok: true, skipped: "gaffer_not_in_group" });
          }
        }
        // {"ping": true}: a one-off test post, to check the bot and channel.
        const body = (await request.json().catch(() => null)) as {
          ping?: boolean;
          score?: boolean;
          freshStart?: boolean;
          demoStart?: boolean;
          balance?: number;
        } | null;
        // {"freshStart": true, "balance": 1000}: clears the signals chat,
        // restarts the record from zero and the test account at that balance,
        // and posts the Vantage invite and the test-mode note.
        if (body?.freshStart) {
          const start = Number(body.balance) > 0 ? Math.min(Number(body.balance), 1_000_000) : 1000;
          const { freshStart } = await import("@/lib/signals-fresh-start.server");
          return Response.json(await freshStart(supabaseAdmin, start));
        }
        // {"demoStart": true, "balance": 1000}: starts the demo account
        // without clearing anything; OG B0T announces it once.
        if (body?.demoStart) {
          const start = Number(body.balance) > 0 ? Math.min(Number(body.balance), 1_000_000) : 1000;
          const { demoStart } = await import("@/lib/signals-fresh-start.server");
          return Response.json(await demoStart(supabaseAdmin, start));
        }
        // {"score": true}: posts the results now and says how it went.
        if (body?.score) {
          const score =
            chatId === null
              ? "skipped: the trade bot can't find the signals chat"
              : await sc.refreshScore(supabaseAdmin, chatId);
          return Response.json({ ok: score === "posted", score });
        }
        if (body?.ping) {
          const messageId = await postToSignalsChannel(PING_TEXT);
          return Response.json({ ok: messageId !== null, ping: messageId !== null });
        }
        // The PC engine is running the signals: the cloud's timed run stands aside (it takes over by itself when
        // the PC's heartbeat goes quiet).
        if (!local && (await engine.pcEngineHolds(supabaseAdmin)))
          return Response.json({ ok: true, skipped: "engine_on_pc" });
        // The switchboard (the Copy Trader B0T's card): posting off means no scan.
        const { engineConfig } = await import("@/lib/engine-config.server");
        if (!(await engineConfig()).group.posting) {
          await saveScanRun(supabaseAdmin, [], "posting is switched off on the switchboard");
          return Response.json({ ok: true, skipped: "posting_off" });
        }
        const { repeatWithin } = await import("@/lib/repeat-within");
        const { deskRunsToday } = await import("@/lib/signal-ai-budget.server");
        const { buildScanDeps } = await import("@/lib/signal-scan.server");
        // The scan deps, built once here and reused by the Boss's manual "send a
        // signal now" button (signal-scan.server.ts), so a hand-triggered signal
        // posts and is followed through the exact same path as an automatic one.
        const startedAt = Date.now();
        const { DESK_WINDOW_MS } = await import("@/lib/signal-scan.server");
        const deps = {
          ...(await buildScanDeps(supabaseAdmin, { chatId, startedAt })),
          note,
          deskUntil: startedAt + DESK_WINDOW_MS,
        };
        try {
          // Every 10 seconds through the minute, so a top setup goes out as
          // soon as it appears rather than at the next minute. Alongside it,
          // every 10 minutes, the AI desk scouts both markets (posts only when
          // every AI agrees), and a random strategy fires every 10–25 minutes.
          // The chart time frames the Boss set on the card (1m up to 60m).
          const { engineConfig: loadEngineCfg } = await import("@/lib/engine-config.server");
          const { framesUpTo } = await import("@/lib/engine-config");
          const scanFrames = framesUpTo((await loadEngineCfg()).frameMax);
          // pg_net gives up after 50 seconds, and a run cut off there never reaches the flood
          // fill (2026-12-01: three scans in four timed out). Every step below gets until
          // SCAN_STEPS_MS; one still going then says "late" and the run moves on to the flood
          // fill, which gets until SCAN_BUDGET_MS. Each step looks again next minute.
          const { byDeadline } = await import("@/lib/run-by-deadline");
          const stepsBy = startedAt + SCAN_STEPS_MS;
          const step = <T>(run: () => Promise<T>, fallback: T) =>
            byDeadline(run, stepsBy, fallback);
          const [
            passes,
            desk,
            random,
            hedges,
            rangeHedges,
            alongside,
            reversals,
            holds,
            trendTight,
            hourly,
          ] = await Promise.all([
            step(
              () =>
                repeatWithin(
                  () =>
                    scanAndBroadcast(supabaseAdmin, {
                      ...deps,
                      // Bitcoin and gold on the charts the Boss chose (1-minute up to hourly).
                      frames: scanFrames,
                    }),
                  // Every 20 seconds (was 10): less server time on Lovable (the Boss, 2026-12-01).
                  // Once per call (cron every 2 minutes): a second pass ran the call out of CPU (2026-12-06).
                  { everyMs: 20_000, lastStartMs: SCAN_LAST_PASS_MS },
                ),
              [],
            ),
            step(
              () =>
                maybeDeskScout(supabaseAdmin, {
                  read: deps.read,
                  news: deps.news,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            step(
              () =>
                maybeRandomSignal(supabaseAdmin, {
                  build: deps.build,
                  read: deps.read,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // Counter-trend hedges against running trades (Boss switch "hedges", off by default).
            step(
              () =>
                maybeHedgeSignal(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // Range hedges at both edges of a ranging market (Boss switch "rangeHedge", off by default).
            step(
              () =>
                maybeRangeHedge(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // Proven patterns beside the engine's own trades (Boss switch "patternsAlongside", off by default).
            step(
              () =>
                maybeAlongside(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // Quick reversal trades on either side (high-frequency mode only).
            step(
              () =>
                maybeReversalSignal(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // Long holds with the bigger trend (every mode since 2026-12-01; 1h chart first).
            step(
              () =>
                maybeHoldSignal(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // High-frequency mode (the copier card's switch): the hedge, range,
            // alongside and reversal steps look again every 10
            // seconds (10, 20, 30 and 40 seconds in), each still behind its
            // own checks; a slow pass makes the later ones skip.
            step(async () => {
              const { hftOn } = await import("@/lib/copy-mirror.server");
              if (!(await hftOn())) return;
              const { HFT_STEP_MS, HFT_LAST_STEP_MS } = await import("@/lib/engine-config");
              const stepDeps = {
                build: deps.build,
                paper: deps.paper,
                gate: deps.gate,
                shadow: deps.shadow,
                post: deps.post,
                follow: deps.follow,
                trade: deps.trade,
                strategyBlocks: deps.strategyBlocks,
                now: deps.now,
                note,
              };
              await repeatWithin(
                async (pass) => {
                  // Pass 0 is the run above.
                  if (pass === 0) return;
                  await Promise.all([
                    maybeHedgeSignal(supabaseAdmin, stepDeps),
                    maybeRangeHedge(supabaseAdmin, stepDeps),
                    maybeAlongside(supabaseAdmin, stepDeps),
                    maybeReversalSignal(supabaseAdmin, stepDeps),
                  ]);
                },
                { everyMs: HFT_STEP_MS, lastStartMs: HFT_LAST_STEP_MS },
              );
            }, undefined),
            // Trend follow with a tight stop (Boss switch "trendTight", on by default; 2026-12-02).
            step(
              () =>
                maybeTrendTight(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
            // At least one signal an hour, in any mode, and right after the quiet-chat nudge (the Boss, 2026-12-02).
            step(
              () =>
                maybeHourlySignal(supabaseAdmin, {
                  build: deps.build,
                  paper: deps.paper,
                  gate: deps.gate,
                  shadow: deps.shadow,
                  post: deps.post,
                  follow: deps.follow,
                  trade: deps.trade,
                  strategyBlocks: deps.strategyBlocks,
                  now: deps.now,
                  note,
                }),
              "late",
            ),
          ]);
          // Flood mode: the slots left of 10 after everything above, from the 1-minute charts.
          const { maybeFloodFill } = await import("@/lib/signal-broadcast.server");
          const flood = await byDeadline(
            () => maybeFloodFill(supabaseAdmin, deps),
            startedAt + SCAN_BUDGET_MS,
            "failed",
          );
          await saveScanRun(supabaseAdmin, notes);
          const passList = passes === "late" ? [] : passes;
          const result = {
            checked: passList.reduce((n, p) => n + p.checked, 0),
            posted: passList.flatMap((p) => p.posted),
            passes: passes === "late" ? "late" : passList.length,
            desk,
            random,
            hedges,
            rangeHedges,
            alongside,
            reversals,
            holds,
            trendTight,
            hourly,
            flood,
            aiRunsToday: await deskRunsToday(supabaseAdmin),
            alertBars: {
              BTCUSD: await deps.alertBar("BTCUSD"),
            },
          };
          return Response.json({ ok: true, ...result });
        } catch (e) {
          console.error("[signals] scan failed", e);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
