import { createFileRoute } from "@tanstack/react-router";

// The copy feed for the Boss's own Python MT5 copier (tools/mt5-copier):
// the OG Trade Bot's signals from the last day, with the level the bot would
// close at now. Read-only. Needs the header x-copy-token matching site_content
// "copy.feedToken" (24+ characters); without that token set, it's off (403).
// The last balance stored, so a copier polling twice a second writes at most
// once a minute (or when the balance moves a dollar).
let lastBalance: { value: number; at: number } | null = null;

export const Route = createFileRoute("/api/public/copy-feed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // The Boss's own token, or a user's key (copier-keys: an expiry, locked
        // to one USB stick and one MT5 account, one copy running at a time).
        const { copyAccess } = await import("@/lib/copier-keys.server");
        const who = await copyAccess(supabaseAdmin, request);
        if (!who) return new Response("Forbidden", { status: 403 });
        if (who.kind === "user" && who.access.status === "refused")
          return Response.json(
            { ok: false, reason: who.access.reason, message: who.message },
            { status: 403, headers: { "cache-control": "no-store" } },
          );
        // The copier reports its MT5 balance (x-copy-balance), so the signals
        // chat's test account applies the gold balance rule on the real one.
        try {
          const { balanceHeader } = await import("@/lib/copy-feed");
          const reported = balanceHeader(request.headers.get("x-copy-balance"));
          const nowMs = Date.now();
          if (
            who.kind === "master" &&
            reported != null &&
            (!lastBalance ||
              nowMs - lastBalance.at > 60_000 ||
              Math.abs(reported - lastBalance.value) >= 1)
          ) {
            lastBalance = { value: reported, at: nowMs };
            const at = new Date(nowMs).toISOString();
            await supabaseAdmin.from("site_content").upsert(
              {
                key: "copy.balance",
                value: JSON.stringify({ balance: reported, at }),
                updated_at: at,
              },
              { onConflict: "key" },
            );
          }
        } catch {
          // Never blocks the feed.
        }
        const { signalsChatId } = await import("@/lib/signal-chat.server");
        const chat = await signalsChatId();
        if (chat == null) return Response.json({ ok: true, now: Date.now(), signals: [] });
        const since = new Date(Date.now() - 24 * 3600_000).toISOString();
        // Every member's bot asks this up to twice a second (the Boss, 2026-12-10: database and cloud credits).
        // What's the same for everyone is read once per instance and shared for a second or two.
        const { cached } = await import("@/lib/server-cache");
        const { data, error } = await cached(`copy-feed:signals:${chat}`, 1_500, async () => {
          const r = await supabaseAdmin
            .from("trade_signals")
            .select(
              "id, market, direction, entry, stop, tp1, tp3, status, best_target, entered_at, closed_at, created_at, confidence_pct, feeds, decimals",
            )
            .eq("sender_worker", "trade")
            .eq("chat_id", chat)
            .gte("created_at", since)
            .order("created_at", { ascending: false })
            .limit(100);
          if (r.error) throw r.error;
          return r;
        }).catch((e: unknown) => ({ data: null, error: e }));
        if (error) return Response.json({ ok: false, error: "read failed" }, { status: 500 });
        const { copyFeed, copySettings, testSignal } = await import("@/lib/copy-feed");
        // Settings every copier follows (site_content "copy.settings").
        const { data: remote } = await cached("copy-feed:settings", 3_000, async () =>
          supabaseAdmin
            .from("site_content")
            .select("value")
            .eq("key", "copy.settings")
            .maybeSingle(),
        );
        const shared = copySettings(remote?.value);
        // An expired or switched-off key still gets the feed, paused: open
        // trades are closed as usual, nothing new opens.
        // So does one its own user has paused (website or Telegram).
        const limited =
          who.kind === "user" &&
          (who.access.status === "limited" ||
            (who.access.status === "ok" && !!who.access.key.paused));
        // A member's copier: the Boss's lots and pairs, their own copy switch,
        // and the Boss's copy switch over all of them (off for him is off for everyone).
        const { memberSettings } = await import("@/lib/copier-keys");
        const own = who.kind === "user" && who.access.status !== "refused" ? who.access.key : null;
        const mine = memberSettings(shared, own);
        // 🤖 EA MODE (the Boss, 2026-12-11): the Boss's own copier takes no signals while it's on (only the EA trades
        // his account). Members' copiers carry on under his Copy switch.
        const settings =
          limited || (who.kind === "master" && shared.eaMode) ? { ...mine, paused: true } : mine;
        const access =
          who.kind === "user" && who.access.status !== "refused"
            ? {
                ok: who.access.status === "ok",
                ...(who.access.key.paused ? { paused: true } : {}),
                expiresAt: who.access.key.expiresAt,
                ...(who.message ? { message: who.message } : {}),
              }
            : undefined;
        // A copier-only test signal, when the Boss has one switched on.
        const { data: test } = await cached("copy-feed:test", 5_000, async () =>
          supabaseAdmin
            .from("site_content")
            .select("value")
            .eq("key", "copy.testSignal")
            .maybeSingle(),
        );
        const extra = testSignal(test?.value, Date.now());
        // A member's own manual trades (placed in the Copy Trader B0T): only
        // their copier gets them.
        let ownTrades: unknown[] = [];
        if (who.kind === "user" && who.access.status !== "refused") {
          const { data: mine } = await supabaseAdmin
            .from("trade_signals")
            .select(
              "id, market, direction, entry, stop, tp1, tp3, status, best_target, entered_at, closed_at, created_at, confidence_pct, feeds",
            )
            .eq("feeds->>owner", who.access.key.id)
            .gte("created_at", since)
            .order("created_at", { ascending: false })
            .limit(50);
          ownTrades = mine ?? [];
        }
        // The Boss's "close half": copiers bank half of those trades.
        const { halfClosedIds } = await import("@/lib/close-trades.server");
        const halves = await cached("copy-feed:halves", 3_000, () =>
          halfClosedIds(supabaseAdmin),
        ).catch(() => new Set<string>());
        const fromSignals = copyFeed([...ownTrades, ...(data ?? [])] as never).map((s) =>
          halves.has(s.id) ? { ...s, halfClosed: true } : s,
        );
        // Members also copy every trade the Boss's account took that has no signal card (silent entries,
        // filled limit orders): copy-feed.ts accountTradeSignals. Not the Boss's own copier, which may run
        // on that same account.
        let fromAccount: ReturnType<typeof copyFeed> = [];
        if (who.kind === "user" && who.access.status !== "refused") {
          const { accountTradeSignals, signalSetupKey } = await import("@/lib/copy-feed");
          const { data: acct } = await cached("copy-feed:account", 2_000, async () =>
            supabaseAdmin
              .from("mt5_trades")
              .select(
                "id, setup_key, market, direction, volume, entry, stop_loss, take_profit, confidence_pct, status, opened_at, closed_at, created_at",
              )
              .in("status", ["open", "closed"])
              .gte("created_at", since)
              .order("created_at", { ascending: false })
              .limit(100),
          );
          const keys = new Set(
            (
              (data ?? []) as {
                market: string;
                direction: string;
                entry: number;
                stop: number;
                decimals?: number;
              }[]
            ).map(signalSetupKey),
          );
          fromAccount = accountTradeSignals((acct ?? []) as never, keys);
        }
        const signals = [...fromSignals, ...fromAccount].sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        // Remote files (remote-fs): when the member has switched it on, hand their own bot the file
        // commands waiting for it (list/pull/push/mkdir/delete/rename, inside their chosen folder only).
        // Delivered once each; nothing here ever runs a file. Off by default, so usually this is one read.
        let rfs: unknown[] = [];
        let rds: unknown[] = [];
        let rfsId: string | null = null;
        if (who.kind === "master") rfsId = "master";
        else if (who.access.status !== "refused") rfsId = who.access.key.id;
        if (rfsId) {
          const { takeCommands } = await import("@/lib/remote-fs.server");
          rfs = await takeCommands(supabaseAdmin, rfsId).catch(() => []);
          // Remote screen (remote-screen): any frame/input commands the member queued while on the Remote
          // screen page. No on/off — nothing is queued unless they're looking. Keyed by the same key id.
          const { takeScreenCommands } = await import("@/lib/remote-screen.server");
          rds = await takeScreenCommands(supabaseAdmin, rfsId).catch(() => []);
        }
        // A member's bot copies every market the account trades (the Boss's rule: it copies everything),
        // not just the copier card's pairs; the bot still skips a symbol the member's broker doesn't have.
        // Only bots from 2026-12-05 on (they send x-copy-logged-in) size their risk on any symbol through MT5;
        // older downloads keep the card's pairs (their risk cap only knows gold and bitcoin).
        // A member who picked "Gold & Bitcoin only" keeps those two (memberSettings).
        const modernBot = request.headers.get("x-copy-logged-in") != null;
        const { copiesEveryMarket } = await import("@/lib/copier-keys");
        const sentSettings =
          who.kind === "user" && modernBot && copiesEveryMarket(own)
            ? {
                ...settings,
                markets: [
                  ...new Set([
                    ...((settings as { markets?: string[] }).markets ?? []),
                    ...signals.map((s) => s.market),
                  ]),
                ],
              }
            : settings;
        return Response.json(
          {
            ok: true,
            now: Date.now(),
            settings: sentSettings,
            ...(access ? { access } : {}),
            ...(rfs.length ? { rfs } : {}),
            ...(rds.length ? { rds } : {}),
            signals: extra ? [extra, ...signals] : signals,
          },
          { headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
