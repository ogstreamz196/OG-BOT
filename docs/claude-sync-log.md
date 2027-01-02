# Claude sync log

Both Claudes (the Boss's and the partner's) read this before starting and
add to it before merging. See `CLAUDE.md` for the routine.

## In progress

- Claude (system map session) · `claude/maintenance` · maintenance switches from OG Messenger (`src/lib/maintenance.ts`, `src/components/Maintenance.tsx`, one wrap in `__root.tsx` and `_authenticated/route.tsx`). Tested; merged 31 Dec on the Boss's yes. Undo: revert 01952d27 and push.
- Codex · codex/messenger-bots · embedded Messenger styling for the authenticated bots page. No bot behaviour changes.

- Pocket Claude (GPD4) · **2026-12-31** · `claude/characters-gallery` · Di55 TRACKZ front page: characters gallery, sample track, "track or video" pop-up. Touches MusicLanding.tsx, CharacterGallery.tsx, SampleTrack.tsx, content/characters.ts, FormatChoiceDialog.tsx, CreateNowWizard.tsx, the OG_MUSIC words in registry.ts. The Boss said "Yes, put it live" on 2026-12-31.

<!-- One line per open task: who · branch · what · files it touches -->

- Dot · `design/bots-crew-promo-assets` · standalone crew promo images and copy for Claude to select · new `sites/bots/promo/` only (no live site or worker changes).

- Boss's Claude · (not started) · Leaving Lovable, steps 3–5 (plan and the
  2026-11-18 notes in `docs/lovable-exit-plan.md`). **Taken over from the
  partner's Claude (the Boss, 2026-11-18: "This will be main Claude").**
  On hold: the Boss and this Claude do it together later; nothing goes on
  the to-do list until the Boss asks. Partner's Claude: please don't start
  it. Will touch `vite.config.ts`, a new `wrangler.jsonc`, a deploy
  workflow, sign-in, `src/routes/lovable/email`, the database client.









- Pocket Claude (GPD4) · **2026-12-27** · **Edge functions still to deploy** after #698: song-url, lyric-video (a link is only made for a
  song's own file; the site already checks).
- Boss's Claude · **started 2026-12-25** · Leaving Lovable: the whole site onto Cloudflare + the hub, jobs onto the Intel
  PC (the Boss, 2026-12-25: "lovable has finished credits, can you now make everything on my intel and alternative
  cloudflare ect"). Running ogbot.co.uk on Lovable cost ~19 credits in the week to 2026-12-25 (database ~15, network ~3,
  functions ~1); at zero credits Lovable can pause the database and the site and bots stop (as on 2026-11-17).
  Plan and order in **To-do → Leave Lovable** below and `docs/lovable-exit-plan.md`. Partner's Claude: don't edit
  `vite.config.ts`, `wrangler.jsonc`, deploy workflows, sign-in or the database client while this line is here.
  **2026-12-29 status:** data copied to the hub (#711). **Lovable's credits are finished now (the Boss, 2026-12-29)**:
  Lovable's database can pause at any time and take ogbot.co.uk and the bots with it, so the Intel site is urgent.
  Lovable stays only for its secrets and read-only checks. Nothing is deleted from Lovable's database.
  **Installed 2026-12-29 14:38 UTC (Intel Claude):** steps 1 to 5 below are done and beta.ogbot.co.uk/welcome answers.
  The hub's secret key went in at 14:50 UTC and beta's live board returns data. The Boss signed in on beta and it worked. Still open:
  a restart test. Switch day is still the Boss's decision.
  **For the Claude on the Boss's Intel PC (the Boss: "Let my partner claude add this session on intel"), pick this up:**
  1. Fetch `lovable-sync`. Read the CLAUDE.md rule "The website itself runs on the Boss's Intel PC", AGENTS.md "Leaving
     Lovable", `tools/site-server/` and `docs/lovable-exit-plan.md` "Status 2026-12-25".
  2. Tunnel (Claude's Cloudflare key can see tunnels but not create them): either the Boss makes it in Cloudflare →
     Zero Trust → Networks → Tunnels → Create (Cloudflared), named `og-bot-intel`, public hostname `beta.ogbot.co.uk` →
     HTTP `127.0.0.1:8787`, and pastes the token into the installer; or, on the PC, `cloudflared tunnel login` (the Boss
     approves in the browser), `cloudflared tunnel create og-bot-intel`, `cloudflared tunnel route dns og-bot-intel
     beta.ogbot.co.uk`, and run it as a service pointing at `http://127.0.0.1:8787`. Never print the token.
  3. Run `tools/site-server/INSTALL-OG-SITE.bat` as administrator from a copy of the repo (it installs Node, the site
     server at `C:\OG-SITE`, the tunnel service and the start-up task). The Boss fills `C:\OG-SITE\site.env` himself
     (secrets copied from Lovable's secrets and the hub's API keys: never in chat or git). If the repo has gone private,
     `GITHUB_UPDATE_KEY` (read-only, this repo) goes in site.env too.
  4. Check: `http://127.0.0.1:8787/welcome` answers 200 on the PC, `C:\OG-SITE\logs\site-server.log` shows "now running",
     then https://beta.ogbot.co.uk/welcome from outside. The data is already in the hub (og_bot); beta reads it.
  5. Write what you did here (Log, newest on top) and tell the Boss. Don't move ogbot.co.uk itself, Stripe or Telegram
     webhooks: that is switch day, with the Boss, after a final data copy (`supabase/hub/README.md` "Data copy, 2026-12-29").
- **Intel Claude · #681 · second check.** Run the paper watchlist in tools/signal-review/README.md against the Intel signals.db copy. Compare counts with the local journal and check units, spread and same-candle stop/target order on practice losses using ticks if available. The Dec 20–24 backup check had 994 settled first observations and no eligible group. Do not interpret silence as success. Six offline checks and 54 relevant engine tests passed locally.

- **Intel Claude · #681 update, 25 Dec.** Please run the read-only commands in `tools/signal-review/README.md` from the PR checkout against the PC's configured Data folder. Compare the replica last close and tag counts with the broker journal. Review the eight tagged finishes below −30 against scan times, trade watch gaps, commissions, swap, rejection and fill times. Five have a cap marker. Two large losses are on the cap introduction date, so establish deployment time first. Keep tickets local. Report aggregate findings here. The replay rejected the proposed filter. Do not enable it. Check the 15-minute or unknown-last-post bypass in signal-gate separately from autopilot and HFT. Only twelve distinct backup signal results were recorded from 10 Dec. MT5 strategy labels cannot substitute for posted outcomes.
  - **26 Dec 2026, checked on the PC (read-only, 00:50 to 01:10 UTC).** Real data folder is `C:\OG-SIGNAL-DATA`. Engine `9d19fd5a7718`, scan and watch ok, posting off. `intel.mjs` matches the cloud exactly (1,162 closes, 479 tagged, 17 at or below −30, "reject"). `practice.mjs` gives 1,000 settled, 145 wins, −0.711R (not 994/142/−0.716R; reason not found, and it isn't late settlement); only 81 of the 145 reached the target. **Not verified:** broker fill and close times, because this PC's MT5 is signed in to a different account (0 of 1,162 tickets in its history); the eight were rebuilt from Vantage ticks as estimates. Practice losses: the typical spread is 38% of the stop distance (median), and MT5 candles are bid prices but `brokerLevels` treats them as mid. Same-candle stop-first agrees with ticks in 265 of 273 decided cases, so keep it.
  - **26 Dec 2026, full rerun on the PC (read-only, 10:45 to 10:58 UTC).** Six offline tests pass. Engine `9d19fd5a7718`, not paused; last scan 10:44:55 and watch 10:45:28 ok, posting off; MT5 bridge connected; store backup 10:35:20, sync 10:35:51. These come from the engine's heartbeat copy and log: the engine folder and its `status.json` are access-denied to this Windows user. `intel.mjs` equals the cloud (1,162 / 479 / 17; baseline 103, −81.34; candidate 28, −39.53; "reject"). `practice.mjs` again gives 1,000 / 145 / −0.711R, not 994 / 142 / −0.716R; the 25 and 26 Dec backups give the same 1,000, so the PC data did not change after the count. Cause of the 994 still unknown. **Broker times for the eight losses are still not verified:** the signed-in MT5 account holds none of the 1,162 tickets; matching by market, size, time and result finds 7 tiny closes (under $2) and none of the eight. From the engine's own records and Vantage ticks: the two on 11 Dec and the one on 24 Dec fit the broker stop; the other five carry the cap marker, booked $2.30, $7.15, $0.50, $0.50 and $0.46 past $30. Practice: target median 0.75R; 754 full-stop losses. Same-candle losses by ticks: of 32 certain from saved times, stop first 12, target first 5, never filled 13, neither 2; of about 338 rebuilt (estimate), stop first 265, target first 8, never filled 56, neither 9. So stop-first is mostly right, but the certain sample is small and weaker than the rebuilt one. Rule unchanged. 970 of 1,000 are in markets with no measured spread; the live spread was at least twice typical in 37 of them.
  - **29 Dec 2026, two points missing from the PR comment (from the 26 Dec PC run, nothing rerun).** (1) Possible bug, not changed: MT5 candles for forex, indices and commodities are bid prices, but `brokerLevels` treats them as mid, so practice buys can fill and stop half a spread early. Not the main cause: replaying all 1,000 at the real bid/ask still gives 95 targets against 635 stops. (2) Suggested forward paper test: from a cutoff fixed in advance, settle practice on real bid/ask, only where the spread is 20% of the stop distance or less. That group also lost in this window (27 targets, 102 stops), so it is a measurement, not a candidate to trade.

- **Intel PC Claude · 2026-12-25 · Signal quality review requested by owner.** Please record the running engine revision, last successful scan and watch (UTC), available closed trade window, and anonymised aggregate results by strategy and market after commission and swap. Check whether profit already includes these costs. Keep account IDs, positions, secrets and raw rows on the PC. Reply in this log. No live orders, restarts, deployments, size or risk changes for this review.

- **music.ogbot.co.uk: try Google sign-in there** (live 2026-12-16; the auth redirect list may need the address).

- **Gemini exchange as a second crypto price check (the Boss, 2026-12-10).** The Boss's Gemini connector is read-only market data (ticker, candles, order book, recent trades; no trading). Idea: before a crypto signal posts (BTC, ETH, SOL, XRP, LTC…), compare Vantage's price with Gemini's public ticker and order book. Skip or warn when they disagree by more than the spread, and use Gemini's order-book depth as a liquidity hint for the weekend crypto trades. Gemini's public API needs no key, so it can run on the PC engine (`tools/signal-engine`) as a worker, with the cloud only as a fallback. Not started.

- **Confirm before a limit fills (the Boss, 2026-12-10: "All"; too big for one go).** Gold buy limits won 32% and lost $288 in 7 days; losers die in 3-8 minutes (filled while price falls through the level). Plan: the Boss's own limit orders (and flood fill's) become watched levels instead of broker orders: the PC watch (every 20 s) waits for price to touch the level, then for a 1-minute candle to close back the trade's way off it, then sends a market order with the stop and take profit (all `placeAutoTrade` gates, `belowFloor`, the stacking cap). Expiry as the fill window; the live page and announcements show "waiting for confirmation". Results check and bench like every strategy (strategy `confirm`). Members' copier unchanged until it's proven.

- **Gold's wins are smaller than its losses (2026-12-10).** Today's gold: 50% won, average win $2.50 vs loss $4.47. The flood trail (#568) changed on 2026-12-10, so judge it on a few days of trades before tuning FLOOD_TRAIL_START/KEEP; losers still take the full stop.

- **The ultimate signal generator (the Boss, 2026-12-09: "Yes" to the plan, step 1 first).** Step 1 is done: the shadow trades live on the PC (#535). Step 2 done (#543, PC check-up #542): Vantage prices from the Boss's MT5 on the PC. Step 3 done (#544): every Vantage market practised nonstop on the PC. Steps 4 and 5 done (#545): records per market and session from the shadow trades, judged on the newest (unseen) trades too, hold losers back and let proven practice markets in. Step 6 was already there (choppy filter, news blackout). Step 8 done (#546): daily records report with allow/stop/undo. Step 7 closed (the Boss, 2026-12-09: "U dont need to make it sole local coz i need internet to trade anyway so continue to use any ai api currently linked to supabase secrets"): no local AI. The AI check stays the existing desk (deskConfirmer, the double-check switch) on the shared AI keys in the secret stores, with its daily budget and no OpenRouter for automatic runs. All steps of the plan are done.

- **OG Signals app (signals.ogbot.co.uk) improvements (the Boss, 2026-12-05: "add all to my to do list").** Done in #479: 2 (guided start) and the simple control room. Remaining, in this order:
  1. Done in #482. **Every Windows-bot trade gets its stop loss AND take profit at the broker** (CLAUDE.md "Balance first" rule). `tools/mt5-copier/og_copier.py` `open_trade` sets `sl` only when `USE_BROKER_STOP` (config/remote `useBrokerStop`) and never `tp`. Change: always send `sl = stopNow` and `tp` = the signal's first target (check the feed field name in `src/lib/copy-feed.ts`), keep `hiddenStop` trades as they are, keep the bot's own trail/half close via `move_stop`. Ask the Boss yes/no first (asked 2026-12-05, no answer yet). Then fix the README line in `universalReadMe` (copier-starter.ts) that says to keep it running.
  2. Done in #483. **Live bot health on the Bot page** (`MyCopierPage`): "Running on PC · MT5 account · last check-in Ns ago" and plain problems with the fix next to each (Algo Trading off, MT5 not logged in, days running out). The bot writes `copier_status.json` locally only: send `error` and `trade_allowed` in the feed check-in headers (`fetch()` in og_copier.py), store them on the key (`copier-keys.ts` lastSeen row), show them in `getMyCopier`.
  3. Done in #486 (keys made by the hub itself, no VAPID keys needed from the Boss). **App notifications without Telegram (web push)**: the OG Signals web app (manifest `/manifests/og-signals.webmanifest`) asks to notify; switches per member: new signal, trade copied, take profit hit, stop hit, days running out. Needs a service worker push handler, VAPID keys (a secret the Boss enters) and a store for subscriptions (site_content or a new table via migration). These become the Telegram panel's real switches (`SignalsTelegramPanel`).
  4. Done in #484. **Results page**: win rate, pips, best/worst markets, a running profit line, and the member's own copied trades beside the signals, counting the spread. Reuse `SignalRecordPanel` data and `RingGauge`/`Sparkline` from `signals-app/art.tsx`.
  5. Done in #485. **Small touches**: next-signal countdown (the signals bot's estimate), market filter on /signals, a share card for winning trades, a Renew button inside the "days running out" warning.
  6. Done in #482 (mirrorLimit). **Limits on both sides (the Boss, 2026-12-05: "use both buys and sells to catch movement in all directions").** The waiting-order book now holds at most 2 per market and side (#480), but the signals still only post the trend side. Plan: when a market posts a limit on one side, also place the opposite-side limit at the nearest opposite structure level (a buy limit at support under price, a sell limit at resistance above), each with its own stop and first take profit at the broker, spaced at least one stop apart (stackBlock); one per side per market. Start in `postOnce`/the plan builder (signal-broadcast.server.ts) and `limitBookChoice`.
  6a. Done in #481 and #482 (ETH, SOL, XRP, BNB, ADA, DOT, LTC, TRX). Still worth a look: the weekend scan log's build_failed counts. **Weekend pairs (the Boss, 2026-12-05).** ETHUSD added (#481). Next: check which other Vantage crypto (LTCUSD, XRPUSD, SOLUSD…) the signals scan and add them to BROKER_SYMBOLS after a contract-size check; look at the scan log's "build_failed" counts at the weekend (signals.scanlog in site_content).
  6b. **Boss decisions still open**: drop the exotic pairs or allow one USD trade at a time; members' lots follow the learned lots (`learnedLotCap`, trade-learning.ts).
  7. **Check live** after #479: the Get started card ticks off on /signals; Quick controls open first on /admin/signals; the signals pages look like ogbot.co.uk (blue edge, silver accent, no green chrome).

- **O.G CA$H: one currency for every OGSTREAMZ app (the Boss, 2026-12-07).** Exact spelling **O.G CA$H**. It's OG B0T's main currency beside card payments (Stripe). The rename is done (#523). The value is already 5 O.G CA$H = £0.99 (`CUSTOM_COIN_UNIT`; the packs are bulk deals on top). Every new account is universal and gets 20 O.G CA$H, set by the Boss in Pricing controls ("Welcome O.G CA$H", app_settings `signup_credits`, already wired through `grant_welcome_bonus`). Other apps can't earn it yet (the Boss decides later): for now it is a payment method only. Next, in order:
  1. ~~**Hub function `ogstreamz-cash`**~~ DONE as `POST /api/public/ogcash` on ogbot.co.uk (#529; the ledger lives in OG B0T's database). Original plan: (OGSTREAMZ hub, beside `ogstreamz-meshy`): `balance`, `spend {user, amount, app, order_id}` (idempotent on app + order_id), `refund {app, order_id}`. Each app calls it from its own server with its own app key, never from a browser. It moves O.G CA$H through OG B0T's existing ledger (`coin_transactions`, the deduct/mint RPCs), so the balance always equals its ledger. A per-app daily spend cap; the Boss has no limit. No cash-out, ever.
  2. ~~**squishi.city (repo `squishy-game-no-ads`): O.G CA$H as the 2nd payment option**~~ DONE (#530 + squishy-game-no-ads main): it's a children's game with no card checkout, so the Boss chose coin packs in its **grown-ups area**, website only. **The Boss still has to:** add app `squishi` in Coins → Prices → "Apps that take O.G CA$H" and put the key in Squishy City's Lovable secrets as `OGCASH_APP_KEY`. Original plan:, beside the card checkout, on the website only (hidden in the phone apps: `useIsNativeApp`, store rules). It is separate from the coins players earn in the game, which stay as they are. The player links their OG B0T account with "Sign in with OG BOT" (same flow as OG CARROM, `src/routes/carrom-connect.tsx`), sees their O.G CA$H balance at checkout, and pays through `ogstreamz-cash` at 5 O.G CA$H per £0.99 of the item's price (round up).
  3. Other apps follow the same pattern once the Boss says how they earn it.

- **Move database and cloud credit use onto the PC (the Boss, 2026-12-10, house rule in CLAUDE.md).** Found in pg_stat_statements (since 18 Nov) and the code, biggest first:
  1. ✅ #561 (shared reads + 1 s HFT poll). **Members' Windows copiers poll `/api/public/copy-feed` every 0.5 s in HFT mode** (`og_copier.py` main loop; 3 s otherwise): ~170,000 requests a day per running member, each a server run plus database reads. Fix: a long-poll or ETag/304 on copy-feed (answers only when something changed), poll 2–3 s, and the feed served from a cache the PC engine refreshes, so a request rarely touches the database. Copier change ships in its self-update.
  2. ✅ #561 (SQL gate applied live, migration recorded). **The cloud's cron still fires `trade-signal-watch` every minute and `signal-scan` every 2 minutes while the PC holds** (pg_net ~68k calls; each wakes a server run just to answer "engine_on_pc", plus the watchdog's reads). Fix: one pure-SQL cron that reads `signals.engine` and only calls the routes when the heartbeat is stale. Needs a migration Lovable applies (one short prompt); keep the watchdog's Telegram alert in that stale branch.
  3. ✅ #563 (realtime already shares one channel per key; its WAL cost comes from write volume, cut by item 4). **Realtime (WAL polling is the top query: 713k calls)**: 11 browser subscriptions (shared-realtime.ts, use-presence, app-settings-realtime, chat). Fix: one shared channel, drop subscriptions on pages that don't need live data, and stop presence when the tab is hidden.
  4. ✅ #563 (held-state.ts). **`site_content` reads (3.5M) and upserts (530k)**: settings and state read per run. Fix: the PC engine keeps them in memory/its own DB and writes to the cloud only when a value changes.
  5. ⛔ Not done on purpose: live shared trade state must stay fresh in the cloud (a PC copy could double-send to members). **`trade_signals` reads (98k+235k)**: the watcher's reads move to the PC's database copy (cloud-copy.ts already keeps the live signal tables), writing back only changes.
  Do one item per PR and check the effect with a pg_stat_statements snapshot before and after (calls per hour).

<!-- The Boss's shared to-do list, also called "the handover" (the Boss, 2026-12-01: "I'll call it todo
list or handover"). When the Boss says "to-do list" or "handover", this is the section. Ideas agreed but
not built yet; the newest hand-over goes first. Formerly "Planned". -->

- **Backup failover (after #471; the Boss, 2026-12-04, chose A + C; 2026-12-06: A is now nightly, the Boss wants the Cloudflare nightly copy only).** The live copy (hub `og_bot_backup`) and the nightly R2 copy are built (`SUB-APPS/hub/backup.md`). Still to do:
  1. Done 2026-12-04: the Boss saved the hub secret `CLOUDFLARE_API_TOKEN`; a test run wrote all 67 tables for 2026-12-04 to R2 (`_status` row `_r2` ok). Check that row after each night's 03:17 UTC run.
  2. Failover: when the main database is down, the site reads from and writes to the hub, and the writes go back to the main database once it's up. Do this with the Lovable exit (`docs/lovable-exit-plan.md`).

- **HANDOVER: MT5 and signals, from the Boss's Claude (2026-12-01; the Boss: "add everything to my todo list, I will hand over to partner claudes").** Read the 2026-12-01 Log entries (#396 to #399) first. In order:
  1. **Check the live site after the Boss's publish.** #396 to #399 are merged; confirm with the Lovable connector (`get_project`, then `deploy_project` if needed) that ogbot.co.uk runs them. Then check the hub logs (`ogstreamz-metaapi`): no more 429 "too many unexisting or undeployed trading accounts". The bot's live data is in Lovable's own database, not the hub's `og_bot` copy (that copy stopped updating at the end of October), so use the Lovable connector's `query_database` for site_content `mt5.autotrade`, `copy.settings` (hft) and `mt5_trades`.
  2. **The Boss's switches.** "Auto-trade the alerts" ON (website MT5 section), ⚡ HFT ON and 🌐 All other pairs ON on the copy card. The Boss sends /start in the copy bot chat for the new keyboard (🧪 BTC test trade; ⚡ Generate Signal Now + 💰 Close trades on one row).
  3. **Watch HFT live:** up to 10 open trades filled from 1-minute charts (maybeFloodFill, scan result field `flood`), up to 5 limit orders in MetaTrader (one per market, a stronger one replaces a weaker one), "I have placed a buy on X @ lot" with the live value edited each minute. Check the scan log for many "waiting_entry" notes (a sign NEAR_ENTRY_R, 0.25 of the stop, is too tight) and for trades skipped by the 70% floor.
  4. Decided 2026-12-07 (the Boss: "Only post signals from all other strats other than HFT and flood"). **HFT and flood orders never get a signals-group card**, filled or not (the copy bot still announces them); every other strategy posts as now. Checked live: over 7 days all 29 non-flood trades had a posted signal, apart from the 2 🧪 BTC test trades. Nothing to change in code.
  5. Done (checked 2026-12-06: `flood` and `spread_at_entry` are on mt5_trades). **Apply migration `20261130010000_mt5_flood_and_spread.sql`** (flood and spread_at_entry on mt5_trades; trades work without it). Needs Lovable or a Claude with that database.
  6. **30-minute charts** on the copy card's Charts step (the candle timeframe type stops at 15m/1h). Looked at 2026-12-06: adding "30m" to the candle and frame types is easy (every candle source has 30m), but the signal builder (`tradeSignalContext` in trade-signal-context.server.ts) only builds entries from 1m/5m (fastFrame), 15m (scalp) or 1h, so a 30m scan would quietly build hourly signals. It needs a 30m entry series, its validity window and a backtest frame first. Left for a session that can watch it live.
  7. Done in #491. **The Windows copier doesn't apply the hold time** (only the website's MT5 follower closes at hold time).
  8. Done in #491. **Boss-only bottom bar in OG B0T:** members must not see the generate/admin buttons meant for the Boss.
  9. **PRO "request update" flow:** a member without OG B0T PRO asks for an update, the Boss gets a Telegram message with a reply button. Waiting on the Boss to confirm the design.
  10. **Sniper entry style 4:** an FVG-50% / retest limit entry with a structure stop that lapses if not filled.
  11. **Clean-up:** archive the stray child session `session_01EPvowKhzjj5GPZKGiay1Uk` (offered to the Boss, not confirmed).

- **AI image, 3D and video rendering for the game (the Boss, 2026-11-29: "add it to my todo list as work which needs to be completed").** Full list in `docs/RENDERING-TODO.md`. Meshy and LTX Studio keys are in the OGSTREAMZ hub's Edge Function secrets (`MESHY_API_KEY`, `LTX_API_KEY`); use them only inside a hub function. Not started. Read the file before you pick it up.

- **Leave Lovable: own Supabase, Cloudflare, the Intel PC and GitHub (the Boss, 2026-11-18; restarted 2026-12-25
  when Lovable's credits ran out).** Lovable becomes nothing (not even the editor). Plan, notes and the Boss's clicks in
  `docs/lovable-exit-plan.md`. Order:
  0. **Bridge (the Boss, today):** keep Lovable's database alive until the switch, either a small credit top-up
     (~20 credits a week at today's use) or accept that it may pause. Nothing else needs Lovable credits: Claudes
     code, merge and publish (Publish → Update and `deploy_project` are free).
  1. **Decided:** the database goes in the OGSTREAMZ hub (`og_bot` schema, already there from step 2, 530 objects
     checked 2026-11-01). Hosting: Cloudflare Workers (the account already runs the Forge, PRINTME3D, bots and CoDUB
     workers). Repeating jobs (scan, watch, backups, crons) run on the Intel PC in the OG SIGNAL ENGINE, Cloudflare
     cron only as the fallback (the Boss's 2026-12-10 rule).
  2. **The Boss's clicks** (about 30 minutes, each secret straight into its dashboard, never chat): Workers Paid
     ($5 a month; the site's server is too big for the free plan's CPU limit), the Worker's secrets copied from
     Lovable (Stripe, Telegram bots, Suno, AI keys, Resend), Google sign-in redirect URLs for the hub, two GitHub
     secrets (`CLOUDFLARE_API_TOKEN`, `OG_BOT_HUB_DB_URL` exists). List in the plan's "Boss's to-do".
  3. **Claude, needs no clicks (next):** bring `og_bot` up to date (every migration since 2026-11-01, via
     `og-bot-hub.yml`), a Cloudflare build of the TanStack Start site (as the Forge did, `wrangler.jsonc` +
     deploy workflow) tested on beta.ogbot.co.uk against the hub, the cron routes moved to the Intel engine.
  4. **Claude, after the clicks:** own sign-in and login emails (hub auth instead of `@lovable.dev/cloud-auth-js`),
     song files to R2, the Lovable email route replaced.
  5. **Switch day** (a quiet half hour, the Boss present): copy the data, point ogbot.co.uk, signals., music.,
     roasttracks. at the Worker, re-point the Telegram, Stripe and Suno webhooks. Lovable kept a week as a safety
     net, then downgraded.

- **One login across OG VAULT and OG BOT (the Boss, 2026-11-08; waiting on
  credits).** A Vault member signs in to ogbot.co.uk with the same username +
  password they use in OG VAULT. OG BOT side (this repo):
  1. `POST /api/public/vault-signin` (new public route). Body JSON
     `{ username, password, ts }` + header `X-Vault-Signature` = HMAC-SHA256 of
     the raw body with shared secret `VAULT_LINK_SECRET`. Reject if the
     signature is wrong or `ts` > 2 min old. Zod-validate; never log the
     password. Look up the account by username: exists + password matches →
     `{ ok:true, action:"signed_in" }`; exists + wrong password →
     `{ ok:false, action:"wrong_password" }` (never reveal whether a username
     exists on its own); no account → create one (that username+password,
     `linked_from="vault"`, `setup_complete=false`) and return
     `{ ok:true, action:"created", setup_url, link_code }` where `setup_url =`
     `https://ogbot.co.uk/vault-setup/<one-time token>` (30 min). Rate limit per
     connection: 5 wrong passwords → 15 min lockout.
  2. `/vault-setup/<token>` page (phone-friendly): ask for a recovery email,
     then a "Connect now" button opening `t.me/Ogstreamzbot?start=<link_code>`.
     The existing Telegram webhook links the chat on `/start <link_code>`, sets
     `setup_complete=true`, sends the intro message.
  3. Sign-in screen: a "Sign in with OG VAULT" choice that asks for the Vault
     username + password and calls the endpoint; on success start a normal
     ogbot.co.uk session.
  Save `VAULT_LINK_SECRET` as a project secret (same value as OG VAULT; never in
  code or chat). OG VAULT side (og-vault-react, the Boss builds once OG BOT is
  live): the logo tap re-asks for the Vault password (Vault never stores it),
  calls this endpoint, and shows the setup QR when a new account is created.

- **OG VAULT (repo og-vault-react, branch main, database = the hub's
  `public` schema, so changes can be applied straight to the hub with
  the database tools):**
  - Done (PR #5 there, 2026-11-03): automatic installs on the Firestick
    through its own ADB, with a build check after. Native part needs store
    APK 1.2.0 (versionCode 3) built in Android Studio and published in Boss
    Controls → Store Updates. Details in that repo's AGENTS.md.
  - Done (OG VAULT PRs #6–#12): Admin tier, Admin Apps, My Apps (uploads
    up to 200 MB, Downloader codes), activity log, the dev.b033 PIN login
    (PIN set in Boss Controls → Members) and member PINs after a streaming
    sign-in. See that repo's AGENTS.md.
  - Done (OG VAULT PRs #14–#19, 2026-11-03): "Stream profile expiry" with
    a live countdown under the header (the stream login's end date, kept on
    the login); sign-in screen shows username + password and a PIN pad side
    by side; member PINs are 6+ digits, unique, and sign in on their own;
    the Boss has no PIN or password rules and can set any member's PIN; the
    dev login is now **dev.b055** (renamed from dev.b033, same account); the
    activity log is full, in plain words, by UK day, and records sign-ins.

- **OG KEYS**, the Boss's own password and API key manager, later an
  add-on like OG Ledger. Plan in `docs/og-keys-plan.md`. A coming-soon card
  is on the home pages and the Boss's API vault (System → API keys) is its
  first piece. Waiting on the Boss (low on credits) and an empty repo.

## Where things stand (handover)

- **Site audit (2026-12-29, #709):** Boss pages on phone and desktop, guest and member on phone, PRO on desktop. Waiting on the Boss: forum.ogbot.co.uk isn't connected; the bookkeeping sync has never sent a sale because ledger.ogstreamz.co.uk no longer exists; no Sports Guide listing since 8 November. Not tried: real payments, making a song, posting.
- **Messenger rework (2026-12-29):** #703 to #706 merged and published; #707 makes the ASK tab open the 0G F0RUM; #708 asks new members their name and shows them what to do. The forum lock is live on the database since 29 Dec, applied by hand with the Boss's yes and checked (members can't write, 18+ read, no `guest_id`, server access unchanged). The same steps are in `supabase/migrations/20261229120000_forum_lock.sql`, safe to run again; don't add another copy to drizzle/migrations. Sending, OG B0T's comeback and removing were tried on the live site on 29 Dec and work.
- **#681 · Offline Intel review**. Five synthetic checks passed including a read-only local SQLite fixture. Historical backup only. The broader strategy-side filter raised the win percentage but worsened expectancy and profit factor. No runtime, copier or PC deployment change. Awaiting independent Intel evidence.
- **#695, CODEX-1** is merged; refund_once.sql awaits the owner. Move MusicDesk unlocking to an authorized server action before considering the draft song grants.

<!-- Whoever finishes a session updates this so the other Claude can pick up. -->

- **0G F0RUM app and Di55 TRACKZ rename (2026-12-28):** built, not sent to Google. Di55 TRACKZ needs version 1.0.1 (2) signed on the Intel and the new name typed into Play Console; the forum app waits for the Boss to decide about Google (its swearing breaks their profanity rule).

- **OG BOT on Google Play (2026-12-27, #694):** version 13 (1.1.1) is on internal testing and the app's wording matches what it
  has. Left for the Boss: listing, age and trader forms, a test purchase, then the send for review.

- **Signals are switched off (2026-12-27, #689):** posting off and the copier paused, so the PC makes no price, news or
  practice calls until the Boss turns posting back on (#690: it also reads its settings from its own memory). Any new repeating signal job must check `signals-off.server.ts`.

- **OG Music on Google Play (2026-12-26, #683, #684):** on Internal testing (1.0.0). Six products live in Play and linked in
  RevenueCat, listing saved as a draft (`SUB-APPS/og-music/store/LISTING.md`). Left for the Boss: reviewer login, content
  rating terms, the RevenueCat service-account file, sending it for review.

- **Owner visual correction (2026-12-24, #674):** restore original flat member nav/active color, Signals display font and panel arrangement, Settings avatar/name/status/inline balance and bare rounded Music filter pills. Keep only measured full values/labels, wrap, 44/56px targets, focus and popover bounds. Existing actions/roles/native data and SEO untouched. [Full](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726462), [comparison](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726403) and all four strict visual runs green at reviewed source. [Independent original/previous/restored images](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726403/artifacts/17795042740) approved; final exact checks include original Settings nav negative gutter diagnostic, no actual page overflow. Root coordinates publication separately.

- **Owner visual correction (2026-12-24, #672):** original shared mode card stacked/large row artwork proportions, spacing/typography and branding restored. Keep only measured complete descriptions, 44px floor (original larger targets retained), wrap and keyboard focus. Actual first two public CTA still visible at 390; original/previous/restored real public and compact fixture comparisons pass, all six first-row actual painted art captures byte-identical original/restored. [Full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51649814040), [visual](https://github.com/ogstreamz196/OG-BOT/actions/runs/51649814010), [independent comparison](https://github.com/ogstreamz196/OG-BOT/actions/runs/51649814010/artifacts/17793383014) green. Existing actions/access/SEO untouched; root coordinates production release.

- **Owner visual correction (2026-12-24, #670):** OG Powers restored to original pre-#652 section/card spacing, proportions, stacked arrangement, artwork background, inline CTA styling and original focus color. Existing artwork/actions/data and SEO unchanged; only invisible defensive wrap kept. Real signed-out original/previous/restored comparisons match original geometry exactly at 390/844/1440. [Full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51644573690), [dedicated visual](https://github.com/ogstreamz196/OG-BOT/actions/runs/51644573683), [independent images](https://github.com/ogstreamz196/OG-BOT/actions/runs/51644573683/artifacts/17792451943) passed, original/restored phone and landscape byte-identical, desktop four decorative pixels. Root coordinates production release and live verification.

- **Owner visual correction (2026-12-24, #668):** original skull-in-TV OG B0T mascot PNGs restored byte-for-byte across primary, Music and Signals install/Apple/favicon asset paths. No substitute art. Original opaque sizes and mask safety confirmed; own prior SVG replacement sources removed, current manifest identity/icon references/head behavior and #666 SEO untouched. [Full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51642653572), [dedicated checks](https://github.com/ogstreamz196/OG-BOT/actions/runs/51642653527), [eight comparison screenshots](https://github.com/ogstreamz196/OG-BOT/actions/runs/51642653527/artifacts/17791307804) passed plus independent comparison review. Root coordinates publication and actual live verification separately.

- **SEO copy review (2026-12-24):** #666. `llms.txt` and primary web manifest description now correctly explain AI song/rap/diss creator and Battle Zone, current O.G CA$H/OG B0T PRO branding, no stale timed/price/promotional claims. Canonical link destinations, all manifest identity/settings, robots/AI consent and subapp manifests unchanged. [Full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798792), [metadata](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798775), [install visual](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798676) green. Publication and independent production checks separate.

- **Visual review (2026-12-24, web install icons):** #663. Distinct core skull/TV, Music record and Signals candlestick install marks, crisp simplified favicons, opaque 192/512 and maskable PNGs, 180 Apple touch assets and editable SVG sources. Existing manifest identity, scope, start, colors and install behavior retained. [Full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51628407980), [visual CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51628408012), [independent contact sheets](https://github.com/ogstreamz196/OG-BOT/actions/runs/51628408012/artifacts/17785154527) green. Signed-out browser confirms actual sub-app manifest/icon labels after hydration. Native Android/iOS/store assets unchanged. Combined publication with #661 after Claude confirms compatibility; live asset verification pending.

- **Visual review (2026-12-24, Music library filters):** #661. Wrapped touch-friendly filters, readable exact style labels and counts, visible keyboard focus, constrained popover. Existing own/community modes, callbacks and small/empty behavior retained. [Full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51624711073), [visual CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51624710981), [18 screenshot artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51624710981/artifacts/17784157489) passed. Isolated silent synthetic component, not full authenticated route; no media or account operations. Integration authorized, release separately verify editor/deployment compatibility. No edge or migration.

- **Visual review (2026-12-24, Settings overview and sections):** #658. Full names/status/values and ≥44px keyboard targets in isolated component fixtures, exact [visual CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51609490434) and [full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51609490318) pass. No auth/account/payment/visibility changes; actual publication and verification separate. No migration or edge change.

- **Visual review (2026-12-24, Signals hero and stat tiles):** #656, exact source [full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51595388735) and [visual CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51595388895) passed. Complete supplied figures/hints, readable responsive headers and accessible existing refresh action. Synthetic fixture only, no live data or trading actions. Owner-authorized integration; publish only after exact editor synchronization and infrastructure compatibility confirmation.

- **Visual review (2026-12-24, mobile navigation):** #653. Clear active and keyboard states and wrapped, aligned mobile tabs; existing route and typing behavior retained. Exact source [full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51583663733) and [dedicated visual CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51583663824) green. Owner approved merge; publish only after earlier music Edge Function deployment compatibility is verified. No migration or edge change.

- **Visual review (2026-12-24, OG powers):** #652. Desktop artwork and compact landscape rows with accessible keyboard focus; same click handlers and content. Exact source checks [51580595001](https://github.com/ogstreamz196/OG-BOT/actions/runs/51580595001) and [51580595057](https://github.com/ogstreamz196/OG-BOT/actions/runs/51580595057) passed. Await final integration and independent production publication, held for existing music edge-function compatibility. No migration or edge change.

- **Visual review (2026-12-24, shared mode cards):** #651. ModeCard retains the original palette, imagery, labels, actions, hit-area behavior and native restrictions. Stacked phone art remains; landscape rows now use a compact art tile, descriptions are not truncated and CTAs wrap at a minimum 44 CSS pixels. CI [51498609470](https://github.com/ogstreamz196/OG-BOT/actions/runs/51498609470) passed TypeScript, Vitest, route audit, rendered public/guest checks, screenshot upload and production build. Independent synthetic preview checks reached all 9 welcome buttons and 4 compact-fixture buttons by keyboard at 390×844, 844×390 and 1440×900, with 44px targets and no clipped copy, card overlap, horizontal overflow, missing assets or browser exceptions. Pending Lovable sync/publish/live verification; no backend or edge change.

- **SEO review (2026-12-24, private route indexing):** #643. Authenticated routes emit `noindex, nofollow` in raw server HTML, public routes retain indexable metadata and their canonicals, and signed-out guests still land on /welcome. CI run [51482469727](https://github.com/ogstreamz196/OG-BOT/actions/runs/51482469727) passed TypeScript, Vitest, route audit, rendered SEO and Chromium checks at 390×844, 844×390 and 1440×900, screenshot upload and production build. Pending release: merge to lovable-sync, Lovable Publish → Update, then verify live HTML; no edge function or database change in #643.

- **Boss's Claude (2026-12-23, lost songs + double refunds):** #641. Needs Publish → Update and these edge functions
  deployed: suno-generate, suno-callback, suno-cancel, admin-reprocess.
- **Boss's Claude (2026-12-22, 3D Printing card):** #639. Done here; the rest of PRINTME3D is in its own repo.
- **Boss's Claude (2026-12-21, site bug scan):** #637. Still to do: Publish → Update, and make sure the six changed
  edge functions are deployed (song-url, unlock-full-song, suno-generate, suno-callback, generate-lyrics, lyric-video).
- **Boss's Claude (2026-12-17, engine + OFFLINE FORGE):** #622. The engine on the Intel PC shares the Forge's AI when
  the Forge has the model, and writes `status.json` for the Forge. Nothing else changed in the engine.
- **Boss's Claude (2026-12-11, EA MODE v2):** #604. EA MODE runs beside every strategy with only the balance floor
  as a brake; the copy card shows a per-strategy +/− counter and re-draws itself each minute. EA still lost in the
  replay after the spread, so judge it on its live line on the card (`mt5_trades` strategy = 'ea').

- **Boss's Claude (2026-12-10, Apify headlines):** #582 widens Apify use beyond the economic calendar to market
  headlines (Google News via `ogbot-news ?feed=headlines`), scored cautiously into `checks.headlines` plus a
  breaking-shock sit-out (`headline-sentiment.ts`). Additive and empty-on-failure, so live signals are unchanged
  without headlines. Open point only the Boss can confirm: the default Google News actor slug (`OGBOT_NEWS_ACTOR`) —
  if headlines never show up in `ogbot_feed.headlines`, the slug needs correcting to one his Apify account runs (one
  env var, no redeploy). This session has a Supabase connector (hub SQL + function deployed by this Claude) but the
  site publish is the Boss's Publish → Update.

- **Boss's Claude (2026-12-05):** picked up the handover. OG Signals list: items 1, 6 and 6a were already done by #481/#482 (ticked); item 2, live bot health, done in #483; item 4, the Results page (/results), done in #484. Item 5, the small touches, done in #485. Item 3, app notifications, done in #486. The Boss's asks of 2026-12-06 (unlink Telegram, Copy Trader bot options, control-room look) done in #487; members' bots copying every account trade, their pinned bot status and own settings done in #488 (ogbot004 must re-download the bot to get every market and the health report). The signals app as a simple bot remote done in #489. Next: 6b (Boss decisions) and 7 (check live), and a live test of app notifications. This session has no Lovable connector, so publish and live checks are the Boss's Publish → Update.

- **Boss's Claude (2026-12-01, MT5 and signals, handing over to the partner's Claude):** the MetaApi account trades again (#396: the spread scanner was setting off MetaApi's rate limit). The ⚡ button scouts every market (#397); the copy bot chat is tidy with its new keyboard, entries go in at market when price is close, and the trade message shows its live value (#398); HFT carries the flood rules with up to 5 limit orders (#399). Waiting on the Boss's publish and switches. Next steps are the first item under **To-do list (handover)**.

- **Boss's Claude (2026-11-16, HFT extras):** the Boss asked for four
  high-frequency-only additions, one merge each: all four done: reversals (#309),
  long holds (#310), more hedging (#311), higher rate (#312). Watch the
  results in the HFT lab and the record before pushing further.

- **Boss's Claude (2026-11-13, Boss console tidy-up):** #295 (jump row) and
  #296 (scrap list) #297 (Money in four tabs), #298 (OG B0T folded into System), #299 (Every switch), #300 (Trading switches on the web) and #301 (Settings regrouped) merged. Next, one area per merge: the five-area layout
  (Home, Members, Trading, Money & Music, System) by moving panels, never
  rewriting them, with every old link redirecting. Don't touch MT5 MetaApi
  auto-trading (the Boss hasn't decided yet).

- **Partner's Claude (2026-11-06, dev.b055 done):** dev.b055 + PIN works
  the same in OG B0T (#247), OG VAULT (OG-VAULT-REACT#25), the booking
  portal (og-booking-portal#30) and Padel Rival (PADEL-RIVAL-REACT#1), all
  merged. Waiting on the Boss for three things:
  - the hub Vault secret `dev_b055_pin`
  - the Lovable secret `OG_HUB_SERVICE_KEY` on Padel Rival
  - publishing OG VAULT and Padel Rival in Lovable (not in the workspace
    a Claude can reach)

  Cloudflare check: ogbot.co.uk isn't on Cloudflare yet (only
  fireunlock, ogstreamz and padelrival are).

- **Partner's Claude (2026-11-06):** #246 merged and published (no
  migrations). Next from the Boss: dev.b055 sign-in in every app with one
  shared key kept as a secret in the hub. Waiting on the Boss's answers
  (which apps, PIN or password), then the plan.

- **Boss's Claude (2026-11-03 09:15, signals stalled):** #222 merged.
  The Boss saw no signals from about 3am. Likely cause: #218's gate (live
  from about 2am) held back any confidence band averaging under 0R (common
  with the take profit inside the stop) and its 3-losses rule could never
  reset with nothing posting. Now only clearly losing records (−0.3R or
  worse) are held back, the streak rule is gone, and after 30 quiet minutes
  the next alert always goes out. Not verified live (no Lovable connector
  here): check the signals chat after the Boss publishes.

- **Boss's Claude (2026-11-03, keyless AI):** #221 merged (no
  migrations). The API vault is still empty: the Boss adds keys himself
  (Claudes can't sign up for accounts, and the sandbox can't reach AI
  providers to test). A keyless Pollinations fallback is now last in the
  free list; test with Ping on the live API keys page.

- **Boss's Claude (2026-11-03, API vault and OG KEYS teaser):** #220
  merged (no migrations). For the partner: the Boss made a hub secret key
  named `og_bot` (OGSTREAMZ → Settings → API Keys) only for OG B0T and
  added it in Lovable as `OG_HUB_SERVICE_KEY`; OG B0T's server uses it to
  read `og_bot.ai_keys`. Still to do on the Boss's side: add `og_bot` to
  the hub's exposed schemas (Settings → Data API). If the takeover's
  Worker needs a hub key, it can reuse that secret or get its own. The
  Boss → System → API keys section is now called "API vault"; it moves
  into OG KEYS later (`docs/og-keys-plan.md`).

- **Boss's Claude (2026-11-03, signal ETA):** #219 merged (no
  migrations). New house rule in CLAUDE.md: the Copy Trader B0T copies
  every signal, good or bad; all accuracy work goes on the signals bot.
  "No signal" cards now say what the chart is waiting for and when the
  next signal is likely.

- **Boss's Claude (2026-11-03, signal gate):** #218 merged (no
  migrations). The Boss's rule: accuracy changes go on the signals bot;
  the Copy Trader B0T copies every signal it posts and only gets copy
  changes. Staying on the demo account for now. Tune `signal-gate.ts`
  from results; held-back alerts show in the report as "Its record has
  been losing".

- **Boss's Claude (2026-11-03, extra AI keys):** #217 merged. Hub table
  `og_bot.ai_keys` created on the hub (supabase/hub/03_ai_keys.sql, no
  Lovable migration). Waiting on the Boss: the Lovable secret
  `OG_HUB_SERVICE_KEY` (the hub's secret key) and og_bot in the hub's
  exposed schemas; the panel says which is missing. For the takeover:
  this already reads from the hub, keep `OG_HUB_SERVICE_KEY` (or point it
  at the same key the Worker uses).

- **Boss's Claude (2026-11-03, choosy copy bot):** #216 merged (no
  migrations). Everyone is watching the Copy Trader B0T's live test; the
  Boss wants its success rate up and to keep tweaking as we go. It now
  only copies alerts that pass `copyDecision` (src/lib/copy-filter.ts),
  decided before entry. Tune those thresholds from its results.

- **Boss's Claude (2026-11-03, more signals):** #215 merged (no
  migrations). The Boss's focus now: win rate up, and more signals for
  free. Keep replies to the Boss about outcomes, not backend detail. Random
  signals every 10–25 min, the chart picked by what's winning, quick ones
  skipped against the 1h trend.

- **Boss's Claude (2026-11-03, later):** #214 merged (no migrations).
  Signals → Results has the Strategy scoreboard; Signals → Backtest has
  "Take profit size", a read-only replay of stored setups with today's
  target against 0.75:1 to 2:1. Nothing live changed. The Boss's AI is
  fine-tuning the bot next. For the customer dashboard later: the Boss will
  sell activation codes that let a customer link their account, start/stop
  the bot, see the live balance and set a max take profit and max daily
  loss; may run it on their own VPS rather than MetaApi to keep costs down.
  Not started; waiting on the Boss.

- **Boss's Claude (2026-11-03, Boss nav):** #213 merged (no migrations).
  Signals is its own Boss area at `/admin/signals` (Controls, Results,
  Report, Backtest, Bots); `/admin/bot?tab=signals|telegram` redirect there.
  System's Diagnostics, Boss actions and More tools are one "Tools & logs"
  tab (`?tab=tools`; old `tests`/`actions` redirect). New Signals panels go
  on `admin.signals.tsx`, not `admin.bot.tsx`.

- **Partner's Claude (2026-11-02, gold retired):** #205 merged (no
  migrations). Signals are Bitcoin only. **Don't add gold back** anywhere
  (scanner, learning, buttons, pages) unless the Boss says so; read
  `src/lib/signal-markets.ts` for markets. Still open: the 1:1 take profit
  question, and the takeover waiting on "Cloudflare prep done".

- **Partner's Claude (2026-11-02, later):** #204 merged (no migrations).
  Gold's no_room filter goes back on at the next filter study. Open
  question for the Boss: the take profit is smaller than the stop
  (about 0.67× when posted); a 1:1 or better target is a strategy call,
  not changed yet.

- **Partner's Claude (2026-11-02):** #203 merged (no migrations). TV and app
  help is always clean. If a member's normal chat gets wrongly cleaned (or a
  TV ask still swears), adjust the word lists in `src/lib/tv-help.ts` and its
  tests. The takeover waits on "Cloudflare prep done" from the Boss.

- **Partner's Claude (2026-11-01, 14:45):** #202 merged (no migrations).
  The Cloudflare prep steps are queued in `telegram.notes` and go out
  within a minute of Lovable publishing. Next for the takeover: wait for
  "Cloudflare prep done", then build the Worker on beta.ogbot.co.uk.

- **Partner's Claude (2026-11-01, 14:10):** #201 merged (no migrations).
  With `SAMPLE_VERSION` 6 the learning history rebuilds from the last 14
  days, then grows a week per study. Until the chart patterns re-prove
  themselves (12+ trades, 55%), they may not post; the engine's own
  signals are unaffected. Still mine: leaving Lovable steps 3–5.

- **Boss's Claude (2026-11-01, 02:55):** synced to `f81161eb` (#193, count
  every signal OG B0T gives — no migrations, nothing new to apply). Type check
  clean, 733 tests pass (6 skipped, none failing), published to ogbot.co.uk.
  Live check: Boss → OG Bot → Signals report loads with rows (6 signals, 2 won,
  3 lost, 40% win rate, 1 running, 0 cancelled; by chart / by confidence / by
  session all rendering). The two fast scalps (`wick_rejection`,
  `exhaustion_reversal` in `src/lib/trade-setups.ts`) only post through the
  proven-setup gate in `trade-signal-context.server.ts` (a setup has to be in
  `liveSetupStats` for that market and clear the confidence floor), and the
  learning history in `src/lib/signal-samples.server.ts` keeps every sample and
  rebuilds itself under a new version — nothing deleted. No open work from the
  Boss's Claude.

- **Partner's Claude (2026-11-01, 01:20):** #192 merged (no migrations).
  After Lovable publishes, within a minute the bottom results post should
  come from Copy Trader B0T, and the closed cards since 16:40 should show no
  dollar amounts. `/api/public/trade-signal-watch` returns `copyTally`
  ("copy bot took over (tidied n)", then "copy bot has it"). No open work
  besides leaving Lovable steps 3–5 (paused).

Updated by the Boss's Claude, 2026-10-31, 23:15, after #188. The Boss pressed
Purge & start at $1,000 at 16:40; the demo runs from there. Nothing open: no open
PRs, nothing in progress from the Boss's Claude. Old branches on GitHub are
merged work, not open work.

- **Boss's Claude (2026-10-31, 23:15):** synced to `44d8cb00` (#188, hub apply
  - data snapshot — `supabase/hub` only, nothing for Lovable Cloud, no
    migrations). One test was failing: `ai-endpoint.test.ts` "free only + Foul
    Mouth ... never Gemini". Cause was the test, not the router — the chat usage
    log is a fire-and-forget database write through the same global `fetch` the
    tests stub, so the `ai_usage_log` insert was counted as a Gemini call
    (confirmed by printing every fetched URL: openrouter → groq → the
    `ai_usage_log` insert). `stubFetch` now answers `/rest/v1/` writes itself and
    never passes them to the test's stub, so the tests only record real model
    calls. Type check clean, 719 tests pass (6 skipped, none failing), build OK,
    published to ogbot.co.uk.

- **Partner's Claude (updated 2026-10-31, 17:00):** back after a pause the
  Boss asked for; no open PRs or branches of its own. Since #180 it has only
  read live state and written this note. Live at 16:59 UTC: Purge & start
  ran at 16:40:25 (`signals.chat.purgedAt`), demo `{start: 1000}` from then.
  The first card after it (BTC sell, 16:45) is in the four-line layout with
  dollars on 0.05 lot (`why`: "76% sure, 20 calls like it lost -0.3R on
  average") and is still open. A BTC sell from 16:40:20, five seconds before
  the purge, is also still open: it's followed quietly and doesn't count.
  The dollar live line ("📍 … (+$…) · time") on a card update hasn't been
  seen yet; check the 16:45 card's next update. Partner's Claude's own open
  work is only leaving Lovable steps 3–5 (paused, see **In progress**).
- **OG B0T in the hub (partner's Claude, 2026-10-31, 23:00):** the
  `og_bot` schema is applied in the OGSTREAMZ hub (migration `og_bot_init`)
  and holds a full snapshot of Lovable Cloud's data from 22:53 UTC, including
  106 members with password hashes (a password test passed). Nothing live
  uses it yet, and it goes stale as Lovable keeps writing. **If you add a
  migration on Lovable, apply the same change to `og_bot` in the hub too**
  (and to the build), or re-run the build and add the difference. How the
  copy works, and its 10-requests-at-a-time rule, are in
  `supabase/hub/README.md`. Open: the Boss exposes `og_bot` in the API
  settings; the dummy account in the hub waits on a Boss-approved delete;
  `extensions.http` is now installed in the hub (used for the apply); the
  edge function `og-bot-import` is switched off (it can be deleted).

- **Both Claudes fixed the same failing tests at once** (#180 merged, the
  Boss's Claude's #181 closed unmerged as a duplicate). To stop that: put
  your line under **In progress** and push it _before_ you start, even for a
  five-minute fix.
- **Published and checked by Lovable (2026-10-31):** everything up to #182.
  712 tests pass, 6 skipped, none failing (the 6 signal checks included);
  type check clean. Seen working: API keys (Telegram "own key"), the demo
  panel (started with $1,000, balance $988.40 at the time, Purge & start
  text mentions the announcement), Boss search, friendship memory table. The
  hub folder is in the project but nothing from it was applied to Lovable
  Cloud (correct). Not checkable by Lovable: the signals chat itself
  (four-line cards, cash updates, the results post); the Boss checks it. The Boss has the publish
  prompts; if a later check shows the signals chat still in the old long
  layout or in points, Lovable hasn't published yet.
- **Signals chat, as the Boss wants it now:** four-line cards
  (`compactCard`), short updates in cash on the demo's lot (`chatLine`,
  `chatLiveLine`), a results post with streak, last ten, win rate, each
  market in cash and "💰 Balance" (`resultsAnnouncement`). Keep it clutter
  free; the Boss reviews layout before it ships ("show me first").
- **Trade management:** lots 0.05 to 0.3 learned from wins and losses
  (`chooseLot`), the 70/30 profit lock (`PROFIT_LOCK`), take profit moves
  (`tpMove`). Rules in AGENTS.md.
- **Wick and reversal scalps (#187):** waiting on the learning loop to
  prove them; the Boss's report and the lesson show each setup's record.
- **Open ideas, not started:** teach the learning loop to replay take profit
  moves (`feeds.tpMoves` is being recorded); count a profit-lock exit as a
  win in the counter (Boss hasn't decided); drop the time in front of each
  card update (offered, no answer yet).
- **Boss's to-dos:** GitHub secret `OG_BOT_HUB_DB_URL` (step 2 of leaving
  Lovable waits on it), expose `og_bot` after the apply, Google keys,
  check the Stripe account before `STRIPE_SECRET_KEY`. OG-BOT and O.G VAULT
  database projects are paused on purpose; OGSTREAMZ is the only active one.
- **Leaving Lovable steps 3 to 5:** the partner's Claude's, paused (see In
  progress).

## Log

- **2027-01-01, Claude (GPD4):** Copy Trader B0T and the OG Trade Bot answer 503 since the move to the Intel: the site there has no TELEGRAM_CREDENTIAL_KEY or SIGNALS_BOT_TOKEN. `tools/site-server/ADD BOT KEYS.bat` copies both from the signal engine's settings on the same PC and restarts the site. Only the Boss runs it. It turns no trading on.

- **2027-01-01 · Claude, GPD4 (branch `claude/telegram-frame-buttons`, no pull request)** · The Boss: "test my telegram buttons". The time frame ➖ ➕ on the copier card (`ef:`) did nothing: the worker bots'
  webhook didn't list them. Fixed. New `telegram-buttons.test.ts` opens every card on the Copy Trader B0T and OG B0T's menu through the real webhooks with a pretend Telegram and database, presses every button, and
  fails if one is dead or breaks (`SHOW_BUTTONS=1` lists the answers). A new button prefix needs adding to the list in `worker-bots/$id.ts`. Undo: revert this commit and push.

- **2027-01-01 · Claude, GPD4 (branch `claude/notifications-stamp`, no pull request)** · Notifications still could not switch on live after the 31 December fix. The Intel sent the right `/sw.js`, but Cloudflare
  had saved the cut-short one under the same ETag, so every recheck answered "not changed" and it would never have left. The file now asks for `/sw-notify.js?v=2`, which gives it a new ETag. Nothing else in
  `vite.config.ts` changed. Cloudflare's copy lasts up to 4 hours. Undo: revert this commit and push.

- **2027-01-01 · Pocket Claude, GPD4 (branch `claude/suno-v61`, no pull request)** · Songs are made with Suno V6.1 (the Boss: "Move it to V6.1"). V5 and V4_5ALL are on the service's discontinued list. New songs, retries and admin
  re-runs share `_shared/suno-request.ts`, which also sends the song's length. Hub functions suno-generate and admin-reprocess point at this commit. First real song, 09:34: made in 40 seconds, but the hub had no `song-files` or `beats` storage, so it could not be saved. Both added that day (`20270101100000_song_storage.sql`, private). The Intel still needs the Boss's `SUNO_API_KEY` for automatic retries.

- **2027-01-01 · Claude, GPD4 · music page look, no new nasheeds** (`claude/music-page-look`). The Boss: "make it look
  like diss tracks app . remove nasheeds from there and create new app just for it". /library now opens with the Di55 TRACKZ
  poster (MusicHero.tsx) and the characters gallery; the library, beats, payments and song progress are unchanged. Nasheed is
  offered nowhere for a new track; old ones keep their style and still finish and retry. Only one player plays at a time.
  The Google Play listing text in LISTING.md no longer mentions nasheeds: the live listing still has to be changed in Play
  Console. Undo: revert this branch's commit and push.
- 1 Jan 2027 · Codex · PR #722 · Only /bots?embed=messenger uses the compact Messenger palette. The authenticated route and Telegram actions are unchanged. Type check, production build and 2109 tests passed. Six skipped. The unrelated welcome visual job did not find the powers section. Real bot changes were not tried.

- **2026-12-31 · Claude, GPD4 (branch `claude/fix-notifications-file`, no pull request)** · Phone notifications and the offline cache could not switch on, on the Intel's copy: `/sw.js` was cut short.
  vite-plugin-pwa wrote it again after the server had listed its files' sizes. `pwaOnce` (`vite-pwa-once.ts`) lets only the browser build write it. The Boss said yes to this edit of `vite.config.ts`; nothing else there changed.
  Checked in a blank Chrome: the old one fails ("script evaluation failed"), the new one is ready. The built-in browser pane blocks every service worker, so don't test it there.
  Also live since tonight: the buy, chat, store view and Android 1.1.1 work below (e4c7a743).

- **2026-12-31 · Claude, GPD4 (branch `claude/fix-store-view-frames`, no pull request)** · The Store frame in OG BOT Messenger's Android app took over the 0G F0RUM's frame (found by the Messenger session).
  Frames in one tab share session storage, so the view is now kept in each frame's own name (`store-view.ts`). `?app=android` also works on `/messenger` and `/bots`: each stays on its own page, with card sales hidden.
  Published with the notification fix (the Boss: "yes publish the store fix once it builds").

- **2026-12-31 · Pocket Claude, GPD4 (branch `claude/foul-mouth-master`, no pull request)** · Hidden notes in Ask OG B0T too: when a private reply fails, comes back empty or takes over 12 seconds to start,
  the Boss (only him) sees who was tried and what went wrong (`hidden-note.server.ts`, never saved in the chat). Savage songs keep the swearing but never threaten: the writer is told so in every language, and English lines
  that slip through are taken out (`_shared/lyric-threats.ts`). `generate-lyrics` on the hub points at this commit.
- **2026-12-31 · Claude, GPD4 (branch `claude/fix-buy-and-broken`)** · The OG BOT Android app (the Boss: "lets fix ogbot apk"). Google rejected its last update (9 October) because the installed icon was a placeholder: the fix, 1.1.1 (13) from
  `claude/android-icon-listing`, is merged here. The app no longer shows card-only items it can't sell (the £9.99 Booster Pack's Buy did nothing). 1.1.1 (13) is already on Google Play's internal testing (seen 2026-12-31); going public still needs the Boss's yes. Nothing was changed in Play Console today. Steps: `store/LISTING.md`.
  New: `/store?app=android` in a frame is the OG Store for OG BOT Messenger's Android app: O.G CA$H items only, no money sales, no other pages (`src/lib/store-view.ts`). No migration, no edge function change.

- **2026-12-31 · Claude, GPD4 (branch `claude/fix-buy-and-broken`, no pull request)** · Nobody got an AI answer on the Intel's copy (the Boss: "whatever is broken ffix it"). Ask OG B0T, the 0G F0RUM's replies, the Telegram bot,
  track titles and the description helper all stopped at `aiChatTarget()`, which only looked for the paid Gemini key. It now counts the free AIs too, and Foul Mouth with no paid key falls back to the other free models.
  A buyer no longer sees the name of a missing key (`PAYMENTS_OFF_MESSAGE`), and a track that can't play says so. No migration, no edge function change.
  A failed new track keeps its paid unlock and retries free, so the library no longer says it was refunded (the Boss still has to decide whether it should be).
  Still broken until the Boss adds the keys on the Intel: card payments (Stripe), making songs (Suno) and songs' sound (Google Drive sign-in).
- **2026-12-31 · Pocket Claude, GPD4 (branch `claude/foul-mouth-master`, no pull request)** · Cuss battles go to the big online swearing model straight away, with the Intel's small model as the cover when nothing online answers
  (the Boss: "test it unti it works like i did look above how savage that was"). In the private chat the Intel's head start is 4 seconds, not 15 ("its gones mega slow"). The switch in his Messenger still decides if the Intel answers members.

- **2026-12-31 · Pocket Claude, GPD4 (branch `claude/foul-mouth-master`, no pull request)** · Hidden notes in the 0G F0RUM (the Boss: "make ogbot talk back to me privatly in the same chat so only i can see it").
  When a reply fails, is slow or a ready line stands in, the Boss alone sees what went wrong (`hidden-note.ts`; `trace` in `AiChatOpts`). The server checks the role; nothing is saved in the room and keys are taken out. No migration.

- **2026-12-31 · Pocket Claude, GPD4 (branch `claude/foul-mouth-master`, no pull request)** · The 0G F0RUM, Ask OG B0T, song titles, description help and the Telegram chat no longer go quiet when the paid Gemini key is
  missing (it is, on the Intel): `aiChatTarget()` now says yes when any free AI is there. Test: `ai-any.test.ts`. No migration, no edge function change.

- **2026-12-31 · Pocket Claude, GPD4 (branch `claude/foul-mouth-master`, no pull request)** · Foul Mouth master script (the Boss: "compile it from all history ever made", then "Lets do it"). Every swear, voice and ready line is in
  `supabase/functions/_shared/foul-master.ts`, with 61 languages; the chat, the 0G F0RUM, Telegram group battles and the song writer read it. Slurs, threats, self-harm and children stay out (a test checks every entry). No migration.
  **Edge function change:** `generate-lyrics` on the hub is moved to this commit. Eleven languages still need a speaker (`NEEDS_A_SPEAKER`).

- **2026-12-30 · #721 · Intel Claude** · "Messenger" means OG BOT Messenger, the Boss's main app at offline.ogbot.co.uk (repo OG-BOT-AI-FORGE), not the 0G F0RUM / Ask OG B0T chat here (the Boss: "make it clear").
  House rule in CLAUDE.md, a line in AGENTS.md, and the store, coin pack, Bots page and OG B0T's script no longer call this site's chat Messenger.
  The forum inside OG BOT Messenger has no Private toggle (his Chat tab is right beside it). Ranks and Bank no longer split over two lines on a phone. No migration, no edge function change.
- **2026-12-30 · Intel Claude (branch `claude/telegram-its-me`, no pull request)** · OG BOT Messenger can ask "Open your passwords?" on Telegram with **It's me** and **Not me** buttons (the Boss: "allow me to press its me button on telegram which lets me in").
  `/api/public/owner-message` accepts two buttons, only from the Messenger, and sends those only to the Boss. The webhook's `vp:` handler (`passwords-press.server.ts`) checks it is the Boss in a private chat, then passes the press on.
  It never sees a password. No migration here, no edge function change here.
  Fixed the same day: it looked for the `boss` role, which no account has, so the question was never sent. Now it's the one account with `admin` or `boss`.

- **2026-12-30 · #720 · Intel Claude** · The 0G F0RUM shown inside another app (OG BOT Messenger's Forum tab) has no back arrow, which used to open the whole website in that tab.
  The Bots page's systems list has O.G Carrom, OG STAYZ, Shehzadi and WHY?, and calls OG BOT Messenger the main app, as the Boss does. No migration, no edge function change.

- **2026-12-30 · #719 · Intel Claude** · When an under-18 answer runs out after five years, they're asked "Are you 18 or over?" again instead of being counted as 18. New taps save
  "9999-12" as the second month, so the database's forum lock and the song functions never move anyone up; `saveAge` clears an answer that has run out. Privacy page matches.
  No migration, no edge function change. The few taps saved on 29 and 30 Dec under #718 are asked again on the site too, but the database would open the forum to them from January 2032.

- **2026-12-29 · #718 · Intel Claude** · **No birthday question anywhere** (the Boss: "Dont ask for birthday anywhere... remove it"): one tap, 18 or over / under 18,
  in `AgeDialog` and `VersionDialog`. Old answers still count, an under-18 answer runs out after five years, the phone app doesn't ask, and shared links to 18+ songs
  stay open to anyone (his decision). Also bug scan 1 (BUGS-1): under-18s and members never asked can't fetch the 0G F0RUM's line of the day or ranks; visitors can't
  post private keys there; a failed read never empties the room, gives free lines back, shows a made-up Sports Guide balance or turns signals "on"; match reminders wait
  when members can't be read; impossible listing dates aren't moved; the phone app knows it's the app on its first draw; CoDUB, Squishy City and PRINTME3D cards are
  real links. No migration. Tests: `bug-scan-dec.test.tsx`, `age-mode.test.ts`.

### 2026-12-30: Roast Tracks is now Diss Tracks, merged into Di55 TRACKZ (branch `claude/play-roast`, no pull request)

- The Boss: "rename roast tracks to diss tracks merge it all", after a check of Google's rules: a second copy of Di55 TRACKZ would very likely be refused.
- `mergedInto: "og-music"` on the `roast-tracks` entry in registry.ts; `resolveMerged` in detect.ts sends its address, phone tag and preview to Di55 TRACKZ. Menu links on the old address open ogbot.co.uk, as on music.ogbot.co.uk.
- The new name is in the app's own files and guides. Folder, id, package names and web address keep the old spelling. Nothing deleted.
- Not carried over: the "PG still insults" style. Di55 TRACKZ's PG is clean, and its listing in Google's review says so. 18+ is unchanged.
- Where things stand: live once ogbot.co.uk is published. No migration, no edge function change.

### 2026-12-29: XAUJPY benched by the Boss (#717)

- The Boss: "Bench XAUJPY, it keeps losing" (about -$273 over 30 days, 27 trades, after the 77 fast fills got their opened time back). New `BOSS_BENCHED` / `bossBenched` in flood-rules.ts: no trades at all on a listed market, from any strategy, no test trades, until the Boss says so. Checked in `placeAutoTrade`, flood fill's `marketOk` and the DCA ladder start. Results stay stored.

- **2026-12-29 · Lovable (the Boss's CoDUB workspace) · branch `lovable/bots-look`, pull request open, not merged or published** · Bots page `/bots` (also OG Messenger's Bots tab): the bots are cards like the apps (picture, @name, a status dot), and a tap opens a panel with the old controls, **Change picture** and a preview of the "/" menus, menu button and chat buttons (the Boss, 2026-12-29). New: `BotLook.tsx`, `bot-photo.ts`, `bot-screens.ts`, `bot-look.test.ts`; `getBotLook`, `setBotPhoto`, `readLook`, `setPhoto`, `tokenFor`. No migration, no new secret, no change to what any bot does. Checked: type check, lint on the changed files, 2,021 tests, and the page at phone and PC sizes with made-up bots. **Not checked: a real bot.** Before telling the Boss it works, after publishing: open `/bots`, tap OG B0T, see its real picture and menus, and change a worker bot's picture once. OG B0T's own picture only changes here when `OG_BOT_TOKEN` is set. Codex's branch `codex/messenger-bots` (styling this page inside the messenger) had no code when this was written: build it on top of this.
- **2026-12-29 · Intel Claude · `claude/stripe-other-apps`, merged straight in** · Every OGSTREAMZ app shares the Stripe account, so the direct webhook gets their events too. A sale, plan, renewal or refund labelled for another app (`metadata.app`) is now ignored: nothing granted, nothing sent to Ledgerly. No label still counts as OG B0T's. Needed before PRINTME3D's card payments go live. Past events checked read-only: the hub holds no live event from another app. Details in AGENTS.md ("Stripe events, two paths"). No migration.
- Intel PC Claude · `pc/practice-bid-candles` · **2026-12-29** · Shadow and practice trades: MT5 candles are bid prices but were judged as mid, so buys filled and stopped half a spread early. Fixed in `followShadows` only; `brokerLevels` and live trade tracking are unchanged. Merged with the Boss's yes. Shadow results feed the learning, so results from this build on don't compare with earlier ones. Files: `src/lib/signal-shadows.server.ts`, `src/lib/signal-shadows.test.ts`.
- **2026-12-29 · #714** · The "Pick your version" pop-up has the same forbidden-channel look as the welcome page. The birthday step after it stays plain. No migration.
- **2026-12-29 · #712** · The welcome page looks like a forbidden TV channel: red glow, warning tape, "Enter if you dare", darker cards. Website only; the phone apps and the birthday question are unchanged. Ideas from ChatGPT and Gemini. No migration.
- **2026-12-29 · Intel Claude · beta.ogbot.co.uk runs on the Intel PC** · OG B0T SITE SERVER and the `og-bot-intel` tunnel
  are installed. At 14:38 UTC, build `7cceae9` answered 200 on `/welcome` at `127.0.0.1:8787` and at beta (both requests
  made from the PC). The tunnel service was installed straight from `cloudflared`, so its token never reached the
  clipboard. The first download failed with a 401 because `GITHUB_UPDATE_KEY` held a value GitHub refuses; that line is
  now commented out, as a public repo needs no key. If the repo goes private, a working key must go back in or updates
  stop. The "OG B0T site" task is hidden from a normal Windows user, so "task not found" without admin proves nothing.
  The Boss added the hub's secret key at 14:50 UTC; `/api/public/live-board`, which uses it, then answered 200 with data.
  The Boss signed in on beta and it worked. **Not done:** a restart test. ogbot.co.uk and the Stripe and Telegram webhooks were not touched.
- **2026-12-29 · Intel Claude · `claude/version-popup`, merged straight in** · New visitors to ogbot.co.uk pick the 18+
  or under-18 version, then give a date of birth, which decides. Details in AGENTS.md ("Version pop-up"). No database
  change.
- **2026-12-29 · Intel Claude · `claude/cash-day-limit`, merged straight in** · O.G CA$H for other apps: the daily limit now holds when requests arrive together (each spend takes its room before the O.G CA$H), and `scripts/test-accounts/cash-check.mjs` tries the whole thing end to end on the PC's private database. Card payments: the return page and Stripe's events file a payment the same way, and an ended PRO plan's old receipt no longer counts (`stripe-session.server.ts`). No migration.
- **2026-12-29 · Intel Claude · `claude/pro-ending-reminders`, merged straight in** · PRO ending reminders on Telegram: the member and the Boss, weekly in the last month plus the last day, plans that won't renew included. A later date set by the Boss survives the plan running out. Three older yearly plans in Stripe were missing `metadata.app = og_bot`, so the hub filed their events as "unknown"; labelled with the Boss's yes, and the site handled them. No migration.

### 2026-12-29 · Boss's Claude · #711 OG B0T's data copied from Lovable to the hub
The Boss: "start removing ogbot from lovable db", then "keep lovable for secrets query calls or whatever". Copy only:
nothing on Lovable changed or deleted. 118,580 rows in 289 batches, Lovable → hub through the temporary edge function
`og-bot-import` (`supabase/hub/11_data_import.sql`: upsert by primary key, triggers and FK checks off per batch,
one-time token, now closed; the old token is refused). Every table matches Lovable's count, the learning history in full
(signal_shadows 76,823, signal_learn_samples 10,700 of 10,705, trade_signals 2,822, mt5_trades 3,378). 128 members:
20 new hub accounts with their password hashes (same passwords work), 106 updated, the two D.EV logins mapped to their
existing hub accounts (`og_bot.import_user_map`). `og_threads` was on Lovable with no migration in the repo: added to the
hub (`supabase/hub/12_og_threads.sql`). The hub's ID counters moved past the copied rows. Lovable keeps writing until
switch day: re-run the copy then (reopen the token, same order: auth.users, auth.identities, then tables; batches of
~350 KB, at most 12 at a time; a few rows written since are the only gaps). Hub chat housekeeping tables (telegram
screen/ephemeral messages, og_messages, community_messages) hold a few October rows Lovable has since tidied: left as
they are. Hub size after the copy is about 290 MB.

- **2026-12-29 · #710** · Test accounts (`scripts/test-accounts`): open the site on the Boss's PC as guest, new, member, PRO and Boss at once, no passwords, against the PC's private database only. Nothing on the site uses it.
- **2026-12-29 · #709** · Site audit fixes. Members who opened a Boss page were sent round for ever (`/admin/users` froze the tab): `NotBoss.tsx` sends them Home once, and a test stops `<Navigate to="/">` coming back in Boss pages. Bot page buttons fit phones, the sports search shows its words, Sports Guide and OG Signals are in the side menu, no white page while the wallpaper loads, O.G CA$H wording in the policy and trust pages, one message when sign-in fails. No migration.
- **2026-12-29 · #708** · New members are asked "What shall we call you?" after their birthday, then get the "Ask me anything" screen the first time they open ASK. Also: usernames of accounts with no real email now show in the 0G F0RUM, the chat no longer covers a pop-up while you type in it on a phone, and a question picked in the 0G F0RUM reaches the private chat. No migration.
- **2026-12-29 · #707** · The ASK tab opens the 0G F0RUM, with a 0G F0RUM | Private toggle at the top. The address decides (`?private=1`), so the saved `messenger_mode` choice, its hook and two scripts are gone. No migration.
- **2026-12-29 · #706** · The 0G F0RUM opens on the newest message: lines growing as they're measured no longer count as scrolling up.
- **2026-12-29 · #703, #704, #705** · Messenger rework. #703: only the site posts to the 0G F0RUM, 18+ read it, email names hidden, chat limits (migration `20261229120000_forum_lock`, live since 29 Dec; hub 14). #704: Ask OG B0T answers survive leaving the chat, Stop and Try again, forum lines show at once. #705: the 0G F0RUM is just the Battle Zone, full screen; staff can remove one message; start screen keeps the saved choice; unused code out. Left: try real sending and removing one message on the live site.
- **2026-12-29 · #681** · Offline signal review tools (`tools/signal-review`), read-only and not used by the site or the signal engine. The checks file is now `replay.check.mjs`: the old `.test.mjs` name made vitest pick up a `node:test` file and fail the SEO check. The filter stays rejected and off. Still open: broker times for the eight losses, the 6 extra practice rows, and the bid/mid candle point (see the #681 items in the to-do list).
- **2026-12-28 · Pocket Claude (GPD4) · branch `claude/bot-hub`, merged straight in** · Bots page `/bots`: every bot, backup and restore, bot admins by Telegram number. Closed: @name alone linking the Boss. No migration. Left: the Boss confirms @faiyaz196's number, then adds it on the page. Plan: `docs/bot-hub-plan.md`.

### 2026-12-28 · Pocket Claude · Members can't change their own referral code in the database (RCODE-1)

A third guard on `profiles`, `protect_referral_code`, applied live by hand with the Boss's yes and checked in the catalog (read only; no member save
tried live). A PRO ID still becomes the code, also when a PRO member changes their username. No app code changed, so nothing to publish. SQL, undo and
check are in `docs/proposed-migrations`, not in drizzle/migrations: don't add them there. Merged without a pull request. Still open, minor: members can
write their own `created_at`, `sign_in_count` and `boss_notified_at`.

### 2026-12-28 · Pocket Claude · Members can't change their own Telegram number or profile email in the database (TGLINK-1, EMAIL-1)

Two guards on `profiles`, applied live by hand on 28 Dec with the Boss's yes and checked in the catalog (read only; no member save tried live):
`protect_telegram_link` (a member can only unlink their own number) and `protect_profile_email` (only the server changes it). No app code changed, so
nothing to publish. SQL, undo and checks are in `docs/proposed-migrations`; they're not in drizzle/migrations, so don't add them there. Merged without a
pull request. Still open: a member without a PRO ID can set their own `referral_code` to any free code; `created_at`, `sign_in_count` and
`boss_notified_at` are writable too.

### 2026-12-28 · Pocket Claude · #702 reviewed, and three database steps on the live site

The Boss: "Check and release Codex". Review of #702 closed two gaps Dot had reproduced: an alert is now queued before it's sent, so a server stopped half way or a queue that is briefly down no longer loses it.
Found on the way: ogbot.co.uk still runs on Lovable Cloud (`public`), while hub/11 and hub/12 had only gone to the hub at the morning release. So from 03:33 UTC saving an age and store grants failed on the live site. No new member joined in that time, and the one who signed in already had an age. All three steps are now live there (`supabase/migrations/20261228120000_store_age_report_steps.sql`, safe to run again) and on the hub (hub/13). Function bodies compared: identical. `live-db-steps.test.ts` keeps the files equal; AGENTS.md has the rule. 1,916 tests pass. No real report, payment or Telegram message was sent.

### 2026-12-28: The nightly R2 backup finishes again
The Boss: "Fix and deploy". Killed at the CPU limit every night from 11 to 27 December, with nothing reported. It now copies in small steps each minute from 03:17 UTC, saves whole rows, and `_status` row `_r2` says "unfinished" until the last table is in. Deployed to the hub; the timer is now `17-59 3-6 * * *`. The 28 December copy was read back: 69 tables, 399,754 rows, same fingerprints as the hub. See `SUB-APPS/hub/backup.md`.

### 2026-12-28 · Claude (Control Center) · Boss dashboard says what needs the Boss
- The Boss: "check the other four on screen, then merge all six". `admin.index.tsx` and `BossOverview.tsx`: one sentence on top, and a number that can't be read says
  "Couldn't read", never 0. Checked in Chrome with made-up data (phone and computer), types and tests. No migration. Merged straight into `lovable-sync`, no PR number.

- **Pocket Claude · 2026-12-27 · #698** · 18+ insult videos for PRO made on the Forge, the 18+ Videos page (first three films added), videos
  offered for the channel, CODEX-1's review points fixed, and work after an answer kept (`keepAlive`: chat memory, Boss alerts, copier
  status). Published. No migration. Not tested: a real signed-in order. The PRO / REAL OG badge no longer folds into a column.

### 2026-12-28 · Pocket Claude · 0G F0RUM, Q&A, Di55 TRACKZ and one OG B0T for the site and the Boss's messenger
The Boss renamed things: Battle Zone is 0G F0RUM, private chat is Q&A, OG Music is 0G B0T - Di55 TRACKZ (site, app and listing; ids and
addresses unchanged). New sub app `og-forum` (0G B0T -Q&A F0RUM, Android only) opens the site's own `/messenger` with the site's swearing.
Savage mode is now the foul mouth switch itself: off still insults, but clean. Asking OG B0T for a picture (18+, website) gets a rude no, and
the Boss's Forge makes it whenever it's next on. The Boss's messenger talks to this OG B0T (`/api/public/forge-chat`) and can change his
script, voice and slang for everyone. A switch in the messenger says whether
the Intel's AI may answer members (on by default); the online models take over when it's off. Four owner Gmails get dev
access after a confirmed Google sign-in, and no page holds the addresses. No migration. 1,869 tests, types and build pass. Not tested: a real
member picture end to end, the Android apps on a phone, Google Play review (it bans profanity, so ask the Boss before sending the forum app).

### 2026-12-28: Store orders retried, and the age answer saved once (#701 and 3eb985db)
The Boss: "Do it". A paid store item that fails to arrive is tried again and given only once (`og_bot.fulfil_store_checkout`), and two tabs can't both save an age (`og_bot.save_age_once`). Both files, `supabase/hub/11_` and `12_`, were applied to the hub before publishing. 1,851 tests pass. No real payment was tested.

### 2026-12-27 · Pocket Claude · #697 A read-only O.G CA$H ledger for OG Apps
The owner's new app manager (apps.ogbot.co.uk, HUB-1 in the shared notes) keeps a sealed copy of every O.G CA$H record, so a
changed, missing or doubled one shows up. It reads through `/api/public/cash-proof` (hub admin key, like gaffer-check). Members
and payment references leave only as one-way hashes (`src/lib/cash-proof.ts`). It can't write anything. No migration.

- **Boss's Claude · 2026-12-27 · #696** · The Intel site updater can download its builds from a private repo: `GITHUB_UPDATE_KEY` in site.env (read-only, OG-BOT only) goes through GitHub's API; without a key it still uses the public link. The website process never receives the key. Setup copies the files next to it instead of downloading them. The PC keeps its old `C:\OG-SITE\site-server.mjs` until setup is run there once: do that before the repo goes private. Not tested on the Intel or against a private repo.

### 2026-12-27 · Boss's Claude · #694 The phone app only promises what it has
The phone app is the under-18 version, but its welcome page, home and PRO screens still sold the Battle Zone, O.G CA$H for every
hit and Foul Mouth. In the app they now say "Cuss OG B0T: private chat, no swearing" (`src/lib/app-cuss-copy.ts`). The website's
text is unchanged (the Boss: "leave website as it is"). Needed before OG BOT goes to Google for review. No migration.

### 2026-12-27 · Boss's Claude · #691 An old switch value is never used when a settings check fails
Found by Dot (SCAN-47 in the shared notes), and right: if the PC noticed a check had failed, #690 still used its own copy of
the settings for up to 90 seconds, so a switch just turned off could still read as on. Now the moment a check fails, or takes
over 10 seconds, every read goes to the cloud until a check works again. Tested. No migration.

### 2026-12-27 · Claude (GPD4) · #695 merged, refunds pay once
Merged CODEX-1. Refund rows now show as "Refund" to members. The older repeats came from the database function refund_generation_charge; the fix is supabase/migrations/20261227160000_refund_once.sql, tested on a throwaway PostgreSQL. The owner said yes on 27 Dec; Lovable applies it.

### 2026-12-27 · Codex Cloud · #695 CODEX-1 refund safety
Twelve concurrent requests paid once in each mocked refund path. TypeScript and 13 focused tests passed.
See docs/CODEX-1.md for ledger reporting, the browser write inventory and the separate video branch review.
The proposed SQL stays outside the migration runner pending owner approval. No live tests or deployment.

### 2026-12-27 · Boss's Claude · #690 The engine reads its settings from the PC, daily copies while off
The Boss: "move the signal engine fully to my intel it doesnt need to query database, just the odd daily synch". Measured
before: about 35 cloud requests every 22 seconds (some 137,000 a day), most of them the same settings read again. New
`settings-mirror.ts` (details in AGENTS.md); trade reads, scans and copies rest while signals are off. Live signals and trades
stay in the cloud, because members' apps read them. The Telegram card says "Signals are off, so nothing is being scanned"
instead of warning that the scan stopped. No migration.

### 2026-12-27 · Boss's Claude · #689 Signals off means off; CoDUB checks every 10 minutes
The Boss, after Supabase said its free allowance was used up (1.08 million hub function calls of 500,000): "dont do any
signal calls when its turned off via telegram or anywhere", "do codub checks every 10mins", "news feeds off if signal is
off". The off switch only stopped posting; the PC's practice, spread readings, news and CoDUB check carried on, about
16,500 calls a day. New `signals-off.ts` / `signals-off.server.ts`: with posting and EA MODE off and nothing live, they all
stop (details in AGENTS.md). Position reads, orders, the loss cap and hidden stops carry on. `POLL_MS` in
`codub-worker.ts` is 10 minutes (was 20 s), straight after each build, and 2 minutes after a failed check. No migration.

### 2026-12-27 · Boss's Claude · #688 Music heading out of blue
Second scan of the live site after #687: 13 pages at phone width with no overflow, broken pictures or wrong wording. The Music
page's "OG Studio · Live desk" line and the name beside "Hey" were blue text; they are silver (`text-coin`) now, and Windows scrollbars are dark. No migration.
Publish after the merge.

### 2026-12-27 · Boss's Claude · #687 Every module checked on a phone, and what was wrong fixed
The Boss: "check each module on ogbot and make the improvements and tweaks as u seee fit." Every page opened signed in at
375 px. Fixed: **members stay signed in when they open Music** (a signed-in member was sent to music.ogbot.co.uk, where they
are signed out; now only visitors go there); the picked timeframe and market on OG Signals were blank white pills (text in the
see-through page colour: `.text-background` is now solid site-wide); the Sports Guide hides fixtures that are over and says
"Last update 8 November" instead of "Live" once it has been quiet for two days, also before anyone buys it (**its Telegram feed
has posted nothing since 8 Nov 2026**: the Boss needs to check TeleFeed / the bot in that group); "26667 days left" reads "No
end date"; the phone header no longer runs off the edge (next-track button from 430 px); store wording "p per O.G CA$H" and no
"OG Coins"; British dates and full song names on Home. New `src/lib/days-left.ts`, `upcomingListing`/`quietSince` in
`sports-listing.ts`, tested. No migration, no new secret. tsc, 1,726 vitest and build pass. Publish after the merge.

### 2026-12-27 · Boss's Claude · Leaving Lovable: Google sign-in ready for the Intel
The Boss: prepare ogbot.co.uk's move to the Intel, no switch-over. On the Intel build (`VITE_DB_SCHEMA=og_bot`) the Google
button uses the hub's own sign-in (`src/integrations/supabase/hub-auth.ts`); on today's site it is unchanged. The plan lists
what's left: the Boss's clicks and the guest sign-in setting. No migration, no new secret, nothing to publish.

### 2026-12-26 · Boss's Claude · Forge songs: the owner's songs open in OFFLINE FORGE's music video maker
The Boss: "music videos from music tracks created on ogbot.co.uk or the music app". New read-only `GET /api/public/forge-songs`
(`src/lib/forge-songs.server.ts`): checks the Forge's own Google sign-in, only the owner's two accounts, and lists their
finished songs with one-hour links. `song-audio` can now be read by other pages (the ticket is still what lets you in).
Nothing on the site looks different. No migration, no new secret. Publish ogbot.co.uk after the merge.

### 2026-12-26 · Boss's Claude · #684 OG Music's store listing, and Google Play news on Telegram
The Boss: "link it so i get updates on my telegram about my listings". The PC engine reads the public store pages hourly and
messages him (`play-listings.ts`, AGENTS.md). OG Music's listing text, graphics and screenshots are in
`SUB-APPS/og-music/store`, with nothing about OG VAULT (his rule). The sub apps' "Coins" tab now reads O.G CA$H. No migration.
Also SEO (the Boss: "fix seo"): `/` no longer says noindex/nofollow (canonical stays /welcome), and music.ogbot.co.uk has its own
title, copy and canonical. The sitemaps for ogbot.co.uk, shared tracks and Carrom had never been sent to Google: submitted in
Search Console on 2026-12-26 and read (6, 138 and 4 pages).

### 2026-12-26 · Boss's Claude · #683 OG Music for Android, and app-store purchases credited
The Boss: "make the ogbot music apk for google playstore with foul mouth settings", "set up google and revcat billing for
music store items". New Android app `og.bot.music` (SUB-APPS/og-music/android, 1.0.0 (1)) that opens music.ogbot.co.uk with
its own header and tabs; its upload key is only on the Boss's Intel (C:\OG-ANDROID\keys). Purchases in every phone app are
now credited by the server after asking RevenueCat (`store-purchases.server.ts`), once each; before this nothing credited
them. `/api/public/boss-alert` messages the Boss on Telegram (Google Play listing news). The savage slider hides itself
until its column exists; `user_preferences.foul_level` was added to the live database directly on 2026-12-26, and the
migration in #682 is safe to run again. Waiting on the Boss: the Google service-account file in RevenueCat and
`REVENUECAT_WEBHOOK_AUTH`. iOS for OG Music isn't built.

### 2026-12-25 · Boss's Claude · #679 The website on the Intel PC (OG B0T SITE SERVER)
The Boss chose his Intel over Workers Paid ("Yes build it on my Intel, change the rule"); CLAUDE.md rule changed. Every
code merge → `intel-site.yml` (node-server build, release `intel-site`) → `tools/site-server` on the PC (C:\OG-SITE,
updates in 5 min, rolls back bad builds) → Cloudflare Tunnel `og-bot-intel` → beta.ogbot.co.uk (ogbot.co.uk on switch
day). `beta-cloudflare.yml` removed. Waiting on the Boss: create the tunnel in Zero Trust, run INSTALL-OG-SITE.bat, fill
site.env (`docs/lovable-exit-plan.md` "Status 2026-12-25"). Next for Claude: step 4 (AI gateway, emails, Google
sign-in, crons to the Intel, songs to R2).

### 2026-12-25 · Boss's Claude · #678 SEO: a missing track stays out of search
Any made-up `/track/<id>` answered 200 with `index, follow` and its own canonical (soft 404s). Now a track that doesn't
exist or isn't shared keeps the friendly "Track unavailable" page but is `noindex, follow` with no canonical; real
tracks unchanged. `scripts/seo-routes-check.mjs` checks `/track/not-a-real-track`. SEO audit of the live site the same day:
robots.txt, both sitemaps (6 pages + 138 tracks), every public page's own canonical and the signed-in pages' noindex
were all correct; addresses like /pricing, /about, /music, /hub and /vault are 404s, not pages.

### 2026-12-25 · Boss's Claude · #677 Leaving Lovable: hub level, schema switch, beta workflow
Lovable's credits ran out (running the site costs ~19 a week, database ~15). Hub og_bot brought level (5 missing objects
applied; verify returns nothing; all 80 tables there). `dbSchema()` on every createClient: `DB_SCHEMA=og_bot` = the hub,
unset = Lovable (live site unchanged). `beta-cloudflare.yml` deploys `og-bot-beta` to beta.ogbot.co.uk once the Boss adds
`CLOUDFLARE_API_TOKEN` to the repo's secrets and Workers Paid. Next: the Boss's clicks (`docs/lovable-exit-plan.md`
"Status 2026-12-25"), then step 4 (Lovable AI gateway, emails, Google sign-in, crons to the Intel, songs to R2).

### 2026-12-25 · Boss's Claude · #675 PRINTME3D is printme3d.co.uk everywhere
The Boss registered printme3d.co.uk: it's the 3D printing shop's business name, website and brand now. The home card says
PRINTME3D and opens the new address; the crew page (`sites/bots`, its own deploy) and the bot fleet list name it too. The old
print.ogbot.co.uk redirects there. New rule in CLAUDE.md: a change to an app's main site also changes its module here in the same job.
Where things stand: publish ogbot.co.uk on Lovable and deploy `sites/bots` after the merge. No migration.

### 2026-12-24 · Owner visual correction · #674 Original member presentation

- Scope only four own existing presentation modules: `MobileBottomNav.tsx` original flat/background/active primary colors, original nav spacing; retain aligned ≥56px links, labels and focus. `signals-app/ui.tsx` Hero/StatTile original display font, weight, spacing/original side arrangement; retain responsive type fit/long numbers single line, complete label/hint and existing 44px refresh keyboard target. Pure `SettingsOverview.tsx` original 64px avatar, inline name/status/date and O.G CA$H balance row, border/pill appearance; wrap long names/values, Top up and nav ≥44px. `LibraryFilters.tsx` original bare rounded pill strip and count type/selected colors, horizontal when all controls fit, only wrap if needed, complete style label, viewport-safe popover, ≥44px targets. No change to route/native/auth/filter/permission/account values, callbacks, trading/financial terms or SEO; no media/audio/account actions. Original art and color theme unchanged.
- Exact reviewed source `03e8016`: [full 51652726462](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726462) passed TypeScript/Vitest/SEO route/public browser/build; all existing own strict visuals [nav](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726344), [Signals](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726316), [Settings](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726328), [library](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726317) green unmodified behavior checks. [Comparison 51652726403](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726403) original exact snapshots (Settings original markup extracted from earlier route with synthetic presentation props only), previous and restored at 320/390/844/1440, normal + stress counts/name. Original palette/display fonts and bare strip verified, independently reviewed [comparison artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51652726403/artifacts/17795042740). No real customer accounts, media or transactions. Original Settings nav uses deliberate `-mx-1` gutter; exact strict tests already validate actual document viewport and all controls, comparison region inner-width overflow is not synonymous with document overflow. Final comparison now explicitly diagnoses same original negative nav margin within actual viewport; no styling change needed if final check passes. Root coordinates free publication and verifies production separately.

### 2026-12-24 · Owner visual correction · #672 Original shared mode cards

- Scope: `ModeCard.tsx`, current AGENTS mode-card presentation line, own test-only fidelity workflow. Restore exact pre-#651 `a2259588` artwork dimensions/breakpoint/layout, title/eyebrow sizing, body/CTA spacing, palette and artwork identity. No new graphics, route, labels, click callbacks, app visibility/access or SEO changes. Keep complete compact descriptions (original actual fixture clipped Carrom/3D/CoDUB/Squishy at 390 and CoDUB at 844/1440), only enforce 44px minimum for original smaller targets (`max(44px, original rem)` preserves original desktop 46.75px), wrap/focus. Public 390 first CTA bottom 818.5→819.48 of 844 still visible; compact 311.05→315.94, also visible. Original 844 art stack (public 378.75², compact 285.625×196.36) restored from prior 90px row; original public/compact CTA was already below fold at landscape height, preserves scroll behavior. Desktop original 170px computed art, public CTA bottom exact 790.6875, no change. All 54 restored card instances complete readable text/art/focus, ≥44px target, no overflow/browser exceptions. Existing labels/actions exact, local fixture callbacks only.
- Visual QA initially detected blank first two rows in an offscreen landscape full-section capture, although image decode passed. Exact in-viewport painted-art checks compare original/current/restored source pixels before and after keyboard/scroll, and repaint first row before whole-section capture. Intermediate desktop comparison correctly caught one-pixel image displacement from unnecessarily reducing originally ~47px CTA; preserved original rem height and all six actual public first-row image captures now match original pixel reference exactly, 844 and desktop viewport byte-identical. No pixel-guard weakening. Exact source `13a132d`: [full 51649814040](https://github.com/ogstreamz196/OG-BOT/actions/runs/51649814040) and [dedicated 51649814010](https://github.com/ogstreamz196/OG-BOT/actions/runs/51649814010) green. Independent reviewer approved [final artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51649814010/artifacts/17793383014). No real accounts, media, or remote traffic in comparison, no actions activated on actual site; root coordinates owner-authorized production release and independent live verification.

### 2026-12-24 · Owner visual correction · #670 Original OG Powers design

- Scope `OgPowers.tsx`, named OG Powers block in `styles.css`, own dedicated visual workflow. Exact pre-#652 original source `df5e498e` comparison against previous `d2a7c5d` and restored. Removed only prior added steel frame/repeating grid, artwork enlargement and landscape row, restored original art sizes, spacing/line heights, flex stack, inline-flex CTA and original focus color. Existing default art/card/CTA sizes unchanged from original, defensive wrapping for long editable content remains invisible in default state. No new art, text/action/route/permission/data or SEO changes, #644 untouched.
- Exact source `13c69d7`: [full CI](https://github.com/ogstreamz196/OG-BOT/actions/runs/51644573690) TypeScript/Vitest/SEO routes/public browser/build green; [dedicated visual](https://github.com/ogstreamz196/OG-BOT/actions/runs/51644573683) actual signed-out welcome original/previous/restored, synthetic loopback with remote/media blocked, three viewports. Restored original art geometry exact at all nine cards (390×844 356.72×132.97, 844×390 538×150, 1440×900 approximately 369×170), CTA heights 46.92/45/51px, all text fits, keyboard and original focus reachable, no overflow or errors. Independent [36 PNG artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51644573683/artifacts/17792451943) review passed: original/restored phone and landscape section images byte-identical, desktop only four decorative pixels. No account, audio or action activations. Root coordinates release and independently verifies live; no duplicate publishing.

### 2026-12-24 · Owner visual correction · #668 Original OG B0T mascot installation artwork

- Owner explicitly requested original design, not substitute design concepts. Replaced the prior #663 stylised art with the exact six approved PNG blobs from pre-#663 `1b83557`, reused at all 18 existing OG B0T/Music/Signals public install/Apple/favicon paths. Original detailed mascot, sunglasses, electric halo and OG B0T wordmark preserved. Sizes already correct (64,180,192,512; RGB opaque), both maskable sizes have zero bright pixels outside the 40% safe radius. No cropping, redraw or variants, no changes to identity/start/scope/manifest links/head selection, OS store packages, app/backend/data or #666 SEO. Removed only nine unused own replacement SVGs; earlier artwork remains in Git history.
- Exact source `4549b0f`, full [51642653572](https://github.com/ogstreamz196/OG-BOT/actions/runs/51642653572) green (TS, Vitest, SEO guard/public browser/build), dedicated [51642653527](https://github.com/ogstreamz196/OG-BOT/actions/runs/51642653527) green: all 18 original Git hashes, dimensions, opaque fill, mask safe zone, actual signed-out app head links and four viewport contact sheets plus four comparisons. [Independent reviewer artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51642653527/artifacts/17791307804) eight images confirmed original and restored identical, prior replacement different. Own icon-specific fixture now asserts original hashes rather than distinct art; no behavior guard changes. Root coordinates owner-authorized merge and production release, independently live-verify hashes. No audio or real accounts tested.

### 2026-12-24 · SEO copy review · #666 Public metadata accuracy

- Read-only public audit: robots and crawler policy already intentional; six public canonical pages, XML sitemap and public track sitemap healthy, raw member pages noindex/nofollow. Both `/welcome` and `/styles/rap` and SEO route check script are owned by #644 and were not edited. Main public AI summary and install description had outdated currency/subscription terms and promotional promises, so the narrow copy-only fix brings them in line with current OG B0T branding and factual product copy. No new URLs, rank claims, account or pricing/eligibility changes, crawler consent or routing changes. No media files or generation.
- Files: `public/llms.txt`, `public/manifest.webmanifest` description only, `.github/workflows/public-metadata-verification.yml`, this handover. Public canonical link destinations exact same; member access is described without altering policy. Tested against actual pull-request base and synthetic loopback app.
- Exact source `9f5dd8d`: full [51631798792](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798792) TypeScript/Vitest/SEO public browser/build green; dedicated [51631798775](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798775) verified served summary/manifest bytes, seven unchanged links, all manifest identity fields except description unchanged, robots and both subapp manifests byte-identical, six public canonical/indexable routes, three authenticated noindex routes and sitemap entries ([summary](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798775/artifacts/17785813368)). Install icon visual [51631798676](https://github.com/ogstreamz196/OG-BOT/actions/runs/51631798676) also passed; no icon changed. No paid research or ranking estimates. Owner-authorized integration after exact final checks, Claude coordinates compatible release; live verification separate.

### 2026-12-24 · Visual review · #663 Web install icon family

- Scope: primary icon PNGs and 3 editable vector mark families in `public/icons/`, primary `public/favicon.png`, Music/Signals `public/manifests/` icon URL references, and `src/sub-apps/SubAppShell.tsx` head-only favicon/Apple link selection with cleanup. Main existing icon paths stay intact; Music and Signals get own icon directories. No names, IDs, start URLs, scopes, colors, install modes, permissions, auth/native policy, backend, payment or native signing/store packages changed. Original larger brand artwork remains in the app.
- Design: unified metallic TV housing, simple high-contrast skull/sunglasses (Hub), record (Music), neutral chart candlesticks (Signals), and simpler favicon SVGs optimized at 16/32/64. Each install source has `install-icon.svg` and `install-icon-maskable.svg` with opaque background, safe mark entirely within the central 40% radius at maskable sizes; PNGs rendered at 192/512, Apple 180, favicon 64. Editable SVGs retained alongside PNGs; render at exact size using an SVG renderer, flatten opaque RGB PNG and re-run visual check.
- Exact source `afcfcce`: [full CI 51628407980](https://github.com/ogstreamz196/OG-BOT/actions/runs/51628407980) TypeScript, Vitest, SEO/route/public SSR checks and production build passed; [visual CI 51628408012](https://github.com/ogstreamz196/OG-BOT/actions/runs/51628408012) passed all 18 unique opaque PNGs, exact dimensions, maskable radius, browser signed-out app-specific manifest/favicon/Apple metadata at 320×740 / 390×844 / 844×390 / 1440×900, no media requests in dedicated fixture. Independent final review [four sheets](https://github.com/ogstreamz196/OG-BOT/actions/runs/51628408012/artifacts/17785154527) passed, including tiny favicon distinction and unchanged large icons. Native OS install/store packaging was not tested. No real member data or media generation/playback; no paid service.
- Owner authorizes compatible combined release of #661 + #663, coordinate Claude after editor exact. Verify actual production asset hashes/manifest references separately. Current primary SEO boundaries audited before release: six canonical public routes and sitemap, 138 public track URLs counted in track sitemap; signed-in route noindex still present. No crawler policy changes. Raw subdomain SSR head still shares main canonical/manifest until app-specific client hydration; separate SEO product-page decision remains.

### 2026-12-24 · Visual review · #661 Music library filters

- Scope: `LibraryFilters.tsx` presentation only. All/Full songs/Locked/By style labels, counts, `hideAll`, fewer-than-three guard, callback order and scroll-to-filter behavior unchanged. Wrap controls instead of horizontal scrolling, minimum 44 CSS px touch targets, focus outline, full long style labels and responsive popover.
- Source `89996e3`: full typecheck, Vitest, SEO/route guards, public SSR/browser checks and production build all green [51624711073](https://github.com/ogstreamz196/OG-BOT/actions/runs/51624711073). Dedicated synthetic browser [51624710981](https://github.com/ogstreamz196/OG-BOT/actions/runs/51624710981) passes own/community 320×740, 390×844, constrained 844×390, 1440×900, empty-style and small-count states. Initial portal geometry measured before Radix positioning; fixture now asserts settled geometry. Independent all 18 screenshots and summary reviewed [artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51624710981/artifacts/17784157489). Long label wraps, no clip/overlap/horizontal overflow, no broken assets/errors, exact local callbacks and ≥44px keyboard targets. No media requests, real data, payment, trading, auth/native-policy or backend changes.
- Owner-authorized integration after final exact check. Claude coordinate production publication once editor exact; independent live static verification still required. No real signed-in Music feature or generation/playback tested.

### 2026-12-24 · Visual review · #658 Settings profile overview and section navigation
Visual-only Settings overview/nav extraction to `src/components/settings/SettingsOverview.tsx` (claim #657). `settings.tsx` still supplies exactly its existing display name, initial, membership date formatting, PRO/REAL OG predicates, O.G CA$H balance, Top up `/store` link, and boss/remote section filters. Header avatar/name/status are readable without truncation, balance uses themed monospaced figures, section anchors wrap and existing Top up/section targets get ≥44 CSS px height and visible keyboard focus. No account/auth/payment/entitlement, visibility/native-policy logic, data or deployment changes. Exact source `cfb458a522c19951b6d1bfe497e28cb7bb49c40f` [visual CI 51609490434](https://github.com/ogstreamz196/OG-BOT/actions/runs/51609490434) passed actual component/theme isolated fixtures at 320×740, 390×844, constrained 844×390 and 1440×900 PRO/REAL OG plus regular 390. Full unbroken 30-character synthetic name, exact formatted membership date/status, 123456789 balance on one line, supplied section links (regular fixture has four, wide fixture six), 33 actual keyboard targets including Top up, minimum 44px height/59.34px width, local hash navigation, no clipping/overlap/overflow/uncaught errors/broken assets. Ten [screenshots](https://github.com/ogstreamz196/OG-BOT/actions/runs/51609490434/artifacts/17776419044) independently inspected; captured component regions, not the authenticated Settings page. The fixture receives supplied section arrays, not permission decisions; existing route filters unchanged by diff. [Full CI 51609490318](https://github.com/ogstreamz196/OG-BOT/actions/runs/51609490318) same head passes TypeScript, 1681 Vitest tests (6 pre-existing skips), 109-route/22-admin audit, raw HTML and three-viewport public browser metadata/redirect and production build. No real account, payments, data, backend or media playback. Owner-authorized integration; actual publication and live proof separate after exact editor/compatibility confirmation.

### 2026-12-24 · Visual review · #656 Signals header and statistic readability
Presentation only in `src/components/signals-app/ui.tsx` (claim #655): OG Signals/Copy/Bot/Results hero artwork and optional side panel adapt to available width; titles stay legible, labels and exact supplied values/hints no longer use ellipsis, existing themed monospaced figures preserve numeric readability, and an existing hint button receives a ≥44 CSS px touch target and keyboard outline. No signal, account, risk, calculation, permission, native-policy, backend, payment, data, trading or deployment behavior changed. Exact source `83683b31cc37be68ebc116986ff82f1dce51063f` [full CI 51595388735](https://github.com/ogstreamz196/OG-BOT/actions/runs/51595388735) passed TypeScript, 1681 Vitest passes (6 existing skips), audit 109 routes/22 admin guards, 13 raw HTML/public and three-viewport browser metadata/redirect checks and production build. Isolated actual component/style fixture [visual CI 51595388895](https://github.com/ogstreamz196/OG-BOT/actions/runs/51595388895) checks 320×740, 390×844, 844×390 with a constrained sidebar, and 1440×900: 36 exact synthetic tiles, unchanged tone classes, complete labels/values/hints, signed +123456.78 and $123,456.78 one line at every width, no clipping/overlap/uncaught exceptions/broken assets, and 4 keyboard Refresh tests each invoking only its fixture callback once. An initial check caught split digits at 320px; corrected themed typography and strengthened the guard. Twelve [screenshots](https://github.com/ogstreamz196/OG-BOT/actions/runs/51595388895/artifacts/17772402203) independently inspected. No live account/data, financial action or media playback. Fixture is not the signed-in app. Owner-authorized integration; publication and independent live verification separate, coordinate with infrastructure owner.

### 2026-12-24 · Visual review · #653 Mobile bottom navigation presentation
Visual-only mobile bottom navigation in `src/components/layout/MobileBottomNav.tsx`: existing OG card/foreground theme, more visible active plate and top marker, inset keyboard focus, wrapping labels and equal-height touch areas. Same five tabs, routes, active matching, native policy, typing-keyboard hide/show, fixed layout and desktop/landscape breakpoint. Exact head `42c776c4524decce1096f5e84695e9f5ce97a6e2` passed [full verification 51583663733](https://github.com/ogstreamz196/OG-BOT/actions/runs/51583663733) and [dedicated visual verification 51583663824](https://github.com/ogstreamz196/OG-BOT/actions/runs/51583663824). The actual component and stylesheet were tested in a synthetic memory-router fixture: at 320×740 all five targets equally 61.125 CSS px high and ≥60.94 wide, bar 69.75 CSS px; at 390×844 all 56×74.875 CSS px and bar 64.81. Ten actual keyboard targets, synthetic route navigation including /buy-coins matching, touch typing hide/show, labels and original hidden layout at 844×390 and 1440×900 verified. Six [screenshots](https://github.com/ogstreamz196/OG-BOT/actions/runs/51583101206/artifacts/17767097793) independently inspected on identical source; final [artifact](https://github.com/ogstreamz196/OG-BOT/actions/runs/51583663824/artifacts/17766114530). TypeScript, 1681 Vitest passes (6 pre-existing skips), route audit 109 routes/22 guarded admin, raw HTML and public browser metadata and production build all pass. No account, playback, purchase, trading, backend, payment, database or deployment changes. Owner authorized integration; actual production publication remains gated on prior #637/#641 edge compatibility.

### 2026-12-24 · Visual review · #652 Responsive OG powers artwork and actions
Visual-only changes in `src/components/welcome/OgPowers.tsx` and the scoped OG powers block of `src/styles.css`: artwork remains recognizable, with a refined steel frame, larger desktop art, landscape side-by-side art and body, readable text spacing, wrapping CTA labels, stable white focus outline and reduced motion. Existing labels/copy, admin edit keys, callbacks, artwork, route metadata and native restrictions are unchanged. Dedicated synthetic browser CI [51580595001](https://github.com/ogstreamz196/OG-BOT/actions/runs/51580595001) at `e61723abad8be154852fe0fcc7f935f48909cb72` measured all nine real CTA targets at 390×844, 844×390 and 1440×900 (minimum actual heights 46.92, 45 and 51 CSS px). Landscape rows 152–165 CSS px; no art/copy overlap, horizontal clipping, broken artwork or uncaught page errors. All targets reached by keyboard, motion reduced; 12 real screenshots independently reviewed in [artifact 17764774842](https://github.com/ogstreamz196/OG-BOT/actions/runs/51580595001/artifacts/17764774842). No real accounts, track generation, payments, protected audio or network traffic outside loopback were used. An initial browser harness timed out before reaching the cards; corrected only its hydration setup, without weakening existing SEO guards. Same exact head [51580595057](https://github.com/ogstreamz196/OG-BOT/actions/runs/51580595057) passed TypeScript, 1681 Vitest tests (6 pre-existing skips), 109-route audit, raw HTML and browser metadata/redirect checks and production build. Publication remains separate and held pending the prior music edge-function compatibility review.

### 2026-12-24 · Visual review · #651 Responsive shared home mode cards
Visual-only changes in `src/components/welcome/ModeCard.tsx`: preserve existing OG B0T art, theme tokens, labels, actions, stretched tap target and native restrictions. Use stacked photos on small screens and progressively sized row art at medium and larger widths, show complete compact descriptions, wrap CTA labels, guarantee a 44 CSS-pixel minimum button and provide visible keyboard focus. CI [51498609470](https://github.com/ogstreamz196/OG-BOT/actions/runs/51498609470) passed all existing checks/build; local public welcome and isolated compact fixture passed all three requested widths and keyboard/geometry checks. Screenshot artifact [17732762482](https://github.com/ogstreamz196/OG-BOT/actions/runs/51498609470/artifacts/17732762482). No script, workflow, behavior, database or edge-function changes. Publish and independent live verification are separate; existing backend rollout compatibility must be checked before publishing.

- 2026-12-24 · Boss's Claude · #650 · **Crew page: every bot has an entrance film, plus a gallery.** Films in R2 (`ogstreamz-bots`); live and checked. A scheduled task checks Dot's `shared/dot-claude` for new crew-site art and adds it to the gallery.

- 2026-12-24 · Boss's Claude · #649 · **Dot's crew campaign art is on bots.ogstreamz.co.uk.** Took both images and the Campaign B copy and metadata from Dot's pack (#647, branch `shared/dot-claude`; #647 not merged). Live and checked. Recorded on the shared index.

- 2026-12-24 · Boss's Claude · #648 · **Crew page: hype films and more addresses.** New crew film and OG B0T's entrance film (Meshy then LTX, hype beat). Also live on botz.ogstreamz.co.uk, bots.ogbot.co.uk, botz.ogbot.co.uk. Waiting on the Boss's OK before the other five bots' films (move films to R2 first: the Worker is ~3.3 MB).

- 2026-12-24 · Boss's Claude · #646 · **Crew film on bots.ogstreamz.co.uk.** Meshy group shot of the six bots, animated with LTX (6 s, ~620 KB), plays at the top of the page. `sites/bots/` only; deployed to the `ogstreamz-bots` Worker and checked live (page 200, video plays, byte ranges 206).

- 2026-12-24 · Boss's Claude · #645 · **PRINTME3D alerts joins OG B0T's workers, and bots.ogstreamz.co.uk is live.** `EXTERNAL_WORKERS` lists the PRINTME3D bot (Gaffer rule, start-link join; it lives in the PRINTME3D repo and the hub). New `sites/bots/` Worker serves the crew page (see AGENTS.md). Still to do: the Boss saves `PRINTME3D_TELEGRAM_BOT_TOKEN` on the hub, then links it from print.ogbot.co.uk/dashboard (📲 Telegram).

### 2026-12-24 · SEO review · #643 Authenticated application routes opt out of indexing
The authenticated layout and its password-change child now emit `noindex, nofollow`; / retains its existing /welcome canonical, and public pages remain indexable with one canonical. No changes to authentication, business rules, database, trading, payment or crawler-consent policy. Added `scripts/seo-routes-check.mjs` and a PR verification workflow using a synthetic backend. CI [51482469727](https://github.com/ogstreamz196/OG-BOT/actions/runs/51482469727) passed TypeScript, full Vitest, route audit, 13 raw HTML checks, 3 viewport browser checks (hydration, public metadata, no horizontal overflow and guest redirect), six screenshots and production build. Publish and independent live check still pending.

### 2026-12-23 · Boss's Claude · #642 CoDUB worker on the Intel: Claude builds ideas sent from Telegram
The Boss: "switch over to my Intel ... If its powered off then the send to claude button on telegram responds with status message asking me to do it manually or turn on Intel", then "Yes to both, build it all". New `tools/signal-engine/codub-worker.ts` in the engine (AGENTS.md has how it works), `CoDUB-Claude-setup.bat` for the one-time setup on the Intel, `hub-key` action on `/api/public/signal-engine` for engines paired before the hub key was in `ENGINE_ENV`, beat field `codub`. Tests `src/lib/codub-worker.test.ts`. No migration (the queue is `codub.claude_jobs` in the hub, applied from the CoDUB repo). The engine picks it up by itself within 5 minutes of publishing.

### 2026-12-23 · Boss's Claude · #641 A failed new version no longer loses the finished song; no double refunds
The Boss: "Yes fix the lost song and double refund bugs". "Cook now" on a finished song cleared its audio before the new version existed, so a failure or Stop lost it, even when it was paid for. The finished version is now kept in `retry_payload.previous` and put back when the run ends with no result (`last-version.ts`). Songs already lost this way get a "Bring back my last version" button that looks for their files. A Stop pressed while a song is being sent is respected, and late results for a stopped run are ignored. Failed-run refunds now share the Stop refund's reference, so a refused then stopped edit pays back once.
No migration. **Edge functions to deploy**: suno-generate, suno-callback, suno-cancel, admin-reprocess (plus the ones from #637).

### 2026-12-22 · Boss's Claude · The engine PC can update again: a key per PC, and a reconnect file
The PC sat on 3a8b449fdb45 since 13 Dec because OG B0T refused its key (`signals.engine.update`: 401, `keyOk` false). There
was one key for all PCs, so a later pairing (13 Dec 20:16) replaced it. Now `signals.engine.auth` holds `{ keys: [...] }`,
one per PC by name (the old row still reads). `RECONNECT-OG-SIGNAL-ENGINE.bat` gives a refused PC a new key after the Boss
approves its code; the engine only stops once that's done. The installer checks the key instead of trusting config.json,
and the PC engine panel says when the PC isn't getting updates. The Boss still has to run the file on the Intel once.

### 2026-12-22 · Boss's Claude · 3D Printing card on both home pages (#639)
The Boss: "add it as a module inside ogbot.co.uk on home page next to the others".
- `PrintingCard` (`src/components/home/PrintingCard.tsx`) sits after OG Carrom on `/welcome` and the members' home, and opens https://print.ogbot.co.uk in a new tab.
- PRINTME3D is its own app (repo PRINTME3D: Cloudflare Worker `printme3d`, hub schema `printme3d`, hub function `printme3d-api`). Nothing else on this site changed. Its handover is `HANDOVER.md` in that repo.
- Art: `og-3d-printing(-480).webp`, the Boss's badge with our own sample models. No migration, no secret.

### 2026-12-22 · Boss's Claude · All AI desk analysts on the RTX 5080 while it's free
The Boss: "Yes use the 5080 for all analysts when free". The card took 14 of about 335 desk answers in a day: one question at a time, and an engine running on the GPD Pocket itself never found its own card (it only looked at other PCs).
- `leaseLocalAi` gives the card up to `GPU_SEATS` (4) questions at once; the chief and the backup stay online. The card gets the chart first and the job last (`localMessages`), so the second analyst reuses what it has read.
- `gpu-seat.ts` looks at this PC first, forgives two slow answers, and times a working seat every 5 minutes, not every 30 seconds.
- "Free" comes from the OFFLINE FORGE (kit 1.9.20) in `%ProgramData%\OG-BOT\gpu.json`: while the Boss renders, chats or games, the card gets no questions and no tests. No file (older kit): used as before.
- **The engine lives on the Intel** (the Boss, the same day: "Signal engine lives on Intel, but powered by beast mode ai"). It was running on the Pocket as well, with nothing to stop both (no doubled trades in 10 days of records). On the PC named in `signals.helper` it now stands by before anything starts (`isHelperPc`): no scans, heartbeat, orders or saved state. Intel off: the cloud runs the signals, as always. No migration.

### 2026-12-21 · Boss's Claude · #637 Site bug scan: private tracks, stuck songs, refunds, lyrics, Battle Zone
The Boss: "Scan site for bugs and fix it." Biggest first:
- **Private tracks weren't private**: any signed-in member with a track's id could stream it (`song-url`) or buy it (`unlock-full-song`). Now owner, past buyers and the Boss only.
- **Songs stuck on "Retrying automatically"**: the retry count lasted the song's whole life and was never reset. New runs reset it and songs that ran out are settled.
- **"Your O.G CA$H were refunded" when it wasn't**: a paid edit that failed after the engine accepted it kept the 2. `refundFailedRun` gives it back once. A failed lyric video no longer makes the next one free.
- **Lyrics**: after the keys were renamed FREE_…, the short-thinking setting was never sent, which can bring back blank lyrics and use up the free tiers.
- **Battle Zone**: two holes in #635. A judged 0 still used the keyword floor, and a streak could pay on a line worth nothing. Also line order, older pages lost on refresh, and typed text lost while a reply was coming.
- Slow card payments no longer lose the song on refresh; My Songs shows more than the newest 12; `/track/<not an id>` no longer gives a 500; passwords need 6 characters everywhere (a reset allowed 5, then username sign-in refused it); sports guide load failure has "Try again"; browser storage and audio playback failures are handled; leftover "coins" wording.
- No migration. **The edge functions changed and need deploying**: song-url, unlock-full-song, suno-generate, suno-callback, generate-lyrics, lyric-video. tsc, vitest and build pass.

### 2026-12-21: 24-hour check, fast fills get their opened time (#636)

- The 24-hour check after aim low went off: only 7 flood trades closed (the bench and MetaApi "undeployed" refusals kept it quiet), net about -$15: mirror +$2.53, flood -$7.45, signal -$11.70. The 24 hours before were -$34 (bitcoin grid PF 0.73), the 6 days before that -$242. Too few trades to change a strategy on.
- Two of the 7 had no `opened_at`: a waiting order that filled and closed between two follow runs went straight to closed without it, so the results checks and benches (which read `opened_at`) never saw them, and they were mostly losers (about 1 a day for 10 days). `followTrades` now takes the time from the entry deal (`openedFromDeals`). Older rows weren't backfilled.
- Gold limit orders on the wrong side of the price get MetaApi's "Invalid price" now and then (3 at 07:11-07:15); no trade is lost, it just retries.

### 2026-12-21 · Boss's Claude · #635 Battle Zone: generic insults earn zero, score shows instantly
The Boss: "make generic insults earn zero and show the score instantly." `calibrateAward` now pays nothing below a judge score of 3 (was 2), and both clapback paths (`postCommunityMessage`, `postGuestBattleMessage`) trust the judge when it scored the line (`judged > 0 ? judged : estimateRoastFloor(...)`) instead of max-ing it with the keyword floor — the floor had been lifting any target-word-plus-swear line into the paying range. The floor is now only a fallback for when no judge ran (no AI / timeout 0). The member room writes `score_tenths` onto the member's own line in the cache on send success (adding the line if its realtime echo is late; realtime dedups on id), so the score shows the instant OG B0T replies rather than after the 10 s refetch. tsc/vitest/build clean.

### 2026-12-21: bench test-trade clock fix (#634)

- The Boss: "Ok start trading. Been quite for a while". Bitcoin was on the bench and its 4-hourly test trade kept being pushed back, because the trade gate in `placeAutoTrade` timed it from the market's newest row of any kind (cancelled waiting orders at 01:26, a refused MetaApi attempt at 02:41). It now counts only trades that really opened (`opened_at` set). Gold was outside its London hours (07:00-16:00 UTC). MetaApi refused some calls from 16:00 Dec 20 to 03:43 with "undeployed account" 429s; the hub function can't redeploy, so watch for it.

### 2026-12-21 · Boss's Claude · #633 Battle Zone: message counter, guest sign-in prompt, low-cusses hint
Reviewed the Battle Zone end to end (Arena, member room, guest room, scoring/award/streak backend, mode wiring) — in good shape, so just real fixes. The member room's "new messages ↓" counter read the member id captured when the realtime channel first subscribed (before auth may resolve), so a member's own lines could inflate it; now read through a ref. Guests who spent their last free cuss were nudged to sign up twice (submit + the remaining<=0 effect); the effect is the sole trigger now. The guest header shows "N free cusses left" once down to the last two so the wall isn't a surprise. Corrected the stale messenger-mode docstring (pre-choice fallback is the Battle Zone; first-timers pick via the greet dialog). tsc/vitest/build all clean.

### 2026-12-21 · Boss's Claude (CoDUB session) · #632 Gaffer check accepts the hub functions' key
The CoDUB alerts bot's Gaffer check got 401: the hub's functions hold the service-role key, not the sb_secret_ key in OG_HUB_SERVICE_KEY. /api/public/gaffer-check now also accepts any key the hub accepts as an admin key (isHubAdminKey, hub-key-check.server.ts, remembered an hour by hash).

### 2026-12-21 · Boss's Claude · #631 Fib zones: every HFT order saved and benched by where it opened against the previous high/low
New `fib-zone.ts`: shallow, fib 0.382/0.5/0.618/0.786, between, at the previous high/low, or past it, from the last 120 five-minute candles. Saved on each order (`mt5_trades.fib_zone`, migration 20261221090000, applied live) and a losing zone per market goes on the bench. The bitcoin backtest found no zone that wins by itself, so it's a learning record, not a filter.

### 2026-12-21 · Boss's Claude (CoDUB session) · #630 CoDUB alerts bot joins OG B0T's workers
The Boss: "Add this bot under the roof of ogbot. Its now one of og bots workers" (chose alerts only). @C_o_D_U_B_bot stays run by the hub's codub-api / codub-telegram (CoDUB-Launchpad) and only sends CoDUB's team alerts; OG B0T lists it under "Workers in other apps" (telegram-external-workers.ts) and answers POST /api/public/gaffer-check (x-hub-key = OG_HUB_SERVICE_KEY) so it stays in a group only while OG B0T and the Boss are both there. Not in telegram_worker_bots, so the webhook keeper leaves it alone.

### 2026-12-20 · Boss's Claude · #629 Bank profit before it turns back, and re-enter
The Boss turned aim low off and asked to "realise profits before they go back into loss ... re enter again if need be". The flood trail now locks 80% of the gain (was 50%) from 2 spreads up (was 2.4), and trades closed in profit no longer block re-entry under the stacking limit. Bitcoin candle replay: an earlier start lost more, keeping more won in both halves. A 24-hour check is scheduled for 2026-12-21 16:44 UTC.

### 2026-12-20 · Boss's Claude · #628 HFT and flood: each side benched on its own, judged on the last 10
"Tweak the hft n flood so they counter balance the losses." Wins were small (a quarter to a third of the target) while losses took nearly the whole stop. Replays on 21 days: benching each side (buy/sell) on its own last 10 trades cut −$596 to −$375. Bigger lots on winners and a fixed-dollar early loss cut both made things worse, so they weren't built. Also fixed the shared `flood-record` cache reading different columns in the trade gate and flood fill. HFT/flood still loses money after this; the newest 10 days didn't improve in the replay.

### 2026-12-20 · Boss's Claude · #627 Learning from 7 losses in a row: the profit-factor bench and the 4-loss pause

The 7 losses were all grid BTC sells, layers stacked in one range that stopped out together as BTC broke upwards (06:00 and 13:09 UTC). New: the bench also catches a record that wins often but loses more (`BENCH_PF` 0.9), and a strategy that just lost 4 in a row on a market sits out there for 2 hours (`streakPaused`). In the 21-day replay the PF bench skips −$300 of flood/HFT trades (the old rule skipped −$146), and every trade the pause would have skipped was a loser. A grid backtest on BTC 1-minute candles found no setting that makes money (every variant had PF under 0.85 on the unseen Nov–Dec data), so the grid constants weren't changed. Flood/HFT overall: 983 trades, −$857.63 in 21 days.

### 2026-12-20 · Boss's Claude · #626 PC update reports and an "Update engine now" button
The site builds the engine fine (7eb976dd2830) but the PC stays on 3a8b449fdb45. The starter now reports how each update
goes to `signals.engine.update` (with its log tail), and the PC engine panel can order an engine update.

### 2026-12-20 · Boss's Claude · #625 Engine update check
The PC has run engine 3a8b449fdb45 since 13 Dec. New public `?file=engine-status` says what the site offers or why the
engine build failed, so the cause can be read without the PC.

### 2026-12-20 · Boss's Claude · #624 Site scan fixes
Scanned ogbot.co.uk (welcome, signals, live, rap page, 404) on phone and desktop. Fixed: stale waiting orders (past
their window, or never sent) now leave the book; countdown shows hours; playlist shows short style labels and one card
per song; footer Sign in opens the form; 404 heading colour; OG Signals card wording. Checks: bun syntax and tests.

### 2026-12-17: OG Music gets a graphical landing like the main site (#623)
The Boss: "it looks different to the original version, i want it all to exact same replica but just the music page with store and library. Make it look like a proper app with graphics rather then just boring plain bland site." The signed-in pages already use the main frame (#621), but the signed-out `/welcome` fell back to the plain `SubAppLanding` shared by every sub app, which is what looked bland. New `src/sub-apps/MusicLanding.tsx` replaces it for a `features.mainShell` app (OG Music only): the master logo with the sweep, the `WelcomeBackdrop` 3D wallpaper with music-only side art, a bold display headline and three cover-art `ModeCard`s (Make a Track → guest wizard, Library, Store). `welcome.tsx` branches to it; Roast Tracks and OG Signals keep `SubAppLanding`. Sign-in and the guest wizard stay the welcome page's own events, so accounts, O.G CA$H and tracks are untouched.

### 2026-12-17: Signal engine shares the OFFLINE FORGE's AI (#622)
The Boss: "Bring in the signal engine on to my offline forge too", then "Both". When the Forge's Ollama (127.0.0.1:11434) on the same PC already has the engine's model, `local-ai.ts` uses it and stops its own 11435 runner (`ai.source` forge/own). Each beat writes a safe `%ProgramData%\OG-SIGNAL-ENGINE\status.json` the Forge shows in Settings → Machines (Forge kit 1.9.6 downloads the model on the Intel).

### 2026-12-16: OG Music looks exactly like the main site (#621)
The Boss: "Make music sub app page replicate main music page. Same with playlist ect". OG Music now uses the main frame (sidebar, header, bottom nav, player, playlists, background music) and the main create wizard (`features.mainShell`); pages it doesn't have open on ogbot.co.uk (`mainSiteRedirect`). Roast Tracks and OG Signals unchanged.

### 2026-12-16: OG Music live (#620)
The Boss added music.ogbot.co.uk in Lovable; Cloudflare already had its records (A/AAAA DNS only, _lovable.music TXT). It answered 200 after Lovable verified it, so MUSIC_APP_LIVE is on: ogbot.co.uk/library opens on music.ogbot.co.uk (website only). Still to try: Google sign-in there.

### 2026-12-16: OG Music sub app, music.ogbot.co.uk (#619)
The Boss asked for a music.ogbot.co.uk copy of the music hub matching the main site, Nasheed included, with the site's music sending people there like signals. Built the web-only sub app `og-music` (same pages and tabs as Roast Tracks, but the main site's styles and clean PG) and `musicAppRedirect` (ogbot.co.uk/library → music.ogbot.co.uk, website only). The redirect is off (`MUSIC_APP_LIVE = false`) until the address is connected; it answers 404 today. Preview now with `?subapp=og-music`.

### 2026-12-16: Report and block on every track, Roast Tracks store rules (#618)
The Boss: "Add the report button to OG Roast Tracks and make it fully store compliant with google and apple". A 🚩 Report button on the shared track page and the library track page (reasons, note, block the creator); someone else's report hides the track at once and alerts the Boss on Telegram; blocked makers' tracks don't play for the blocker. Sign-up needs the Terms tick, Terms say zero tolerance, 18+ asks to confirm age in Roast Tracks. Uses the existing `community_reports` and `community_blocks` tables, so no migration. Still for the Boss before submitting: RevenueCat keys, the app's own icon and feature graphic, a test account for reviewers.

### 2026-12-15: Lyrics without Pollinations (#616)
A song sang Pollinations' out-of-credits notice: `generate-lyrics`' `outputIssue` never refused anything, so the notice passed as lyrics. Pollinations is off the lyrics tiers (Groq, OpenRouter, free Gemini, paid Gemini now), and every tier refuses provider notices so the next API writes the song.

### 2026-12-13 · Boss's Claude · #615 Laptop setup: the online check's task fixed
Windows refused the task with the short account name ("The parameter is incorrect", UserId:GPD4). It now uses the full
account name and its own principal, and a failure there no longer stops the rest of the setup.

### 2026-12-13 · Boss's Claude · #614 The Boss's status board
Local PC, local copy bot, GPD Pocket, RTX 5080, copy trading with its master switch, and the signal engine, live, on the
control room and the Bot tab (Boss only). Members follow the master switch only. Checks: bun syntax only.

### 2026-12-13 · Boss's Claude · #613 Laptop online check
The laptop tells the website once a minute while it's on (from any network; `helper-beat.ts`, + tests); the PC engine
panel shows online or last seen, with its graphics card, AI and Tailscale. The Boss re-runs the laptop setup once.
Jobs from anywhere still need Tailscale on the NUC (the Boss, when home). Checks: bun syntax and tests only.

### 2026-12-13 · Boss's Claude · #612 The graphics-card PC helps from any network
Over the Boss's own Tailscale network (both PCs signed in once): the engine looks there first, then the home network;
the laptop's setup installs Tailscale and opens Ollama to it and the home network only. Checks: bun syntax and tests.

### 2026-12-13 · Boss's Claude · #611 The Boss's own copier key is always on
/copier told the Boss "Message the Boss" over his old switched-off member key; his key is now shown always on with no
end date (`bossView` in `keyOfUser`, + test). Checks: bun syntax and tests only.

### 2026-12-13 · Boss's Claude · #610 The graphics-card PC joins the AI desk
The Boss's GPD Pocket 4 + RTX 5080: one-time setup from the PC engine panel (Ollama on the home network, qwen2.5:14b);
the engine finds it on the home network whenever it's on (`gpu-seat.ts`) and gives it the desk's first local seat.
Code jobs for local AI were discussed and left out at the Boss's word. Checks: bun syntax and tests only.

### 2026-12-12: 🛰️ AUTOPILOT — the PC trades every accuracy-passing setup (#606)
The Boss: "Let my pc actively scan for set ups and initiate it", and chose "trade every valid setup". The scan already runs on the PC every 60 s and places trades through `placeAutoTrade`, but trading was tied to the posting gate, so a setup the gate held back was neither posted nor traded. I split the gate: `tradeGate` is the accuracy half only (the market/session bench from practice records), and `gate` stays accuracy plus the posting throttle (confidence floor, cooldown, quiet window). With autopilot on, `postOnce` trades every setup that passes `tradeGate` even when the full `gate` holds it back for posting — the limit-order path and the entered path both trade silently and log the scan outcome `autopilot`, returning no card. The group still only sees what passes the full gate, so posting and the copy feed are unchanged. The account's own brakes (the balance floor, the $30 cap, concurrency, the per-strategy bench) all stay in `placeAutoTrade`/`roomForAnother`/`tradeGate`. Switch: copy settings `autopilot` (on unless set to false; `autopilotOn`/`autopilotSwitch` in copy-feed.ts), Copy Trader B0T card "🛰️ AUTOPILOT" beside EA MODE (`cs:auto:on|off`, also allowed from the website switches). Only the Boss's account; members' copiers are unchanged. The Boss also asked for the win rate from all trades, not just signals: that tally already exists and needed no change — the Telegram group's results post counts every closed `mt5_trades` row via `realTradeForm` (since 2026-12-01) and the Boss's Copy Trader B0T card counts them with `accountTally` plus a per-strategy breakdown, so autopilot's silent trades land in both as soon as they close.

### 2026-12-12: EA MODE counts Vantage's spread (#605)
The Boss: "Do it so vantage spread is considered when ea mode". `eaLevels` puts the stop 1.2 ATR from the price the trade closes on (bid for a buy, ask for a sell), counts 1R as stop plus spread, sets the take profit at 2R of that, and skips setups where the spread is over 10% of the stop. Replayed on Sep-Nov 2026 BTC at $17 spread: −39R instead of −163R, 3.5 trades a day instead of 10. Still a loss, and the Boss was told.

### 2026-12-11: EA MODE without brakes, per-strategy counter and a live card (#604)
The Boss: "Remove the brakes, only brake applies when balance goes low. Lets allow turning it on same time as other strategies. Show a live counter of profit or loss per trade taken from each strategy. Keep it updated". EA MODE lost its limits and bench (`eaGate` gone) and no longer turns anything off or pauses the Boss's copier (`eaPrev` gone); EA trades skip the stacking cap and HFT's flood gates, and only the balance floor stops them. The card now shows every strategy's + or − dollars (closed since the tally's start plus open live profit) between the month-after-costs line and the open trades, and `copy-card-live.server.ts` re-draws the newest card about once a minute from the watch route (24 hours after the Boss last opened or tapped it).

### 2026-12-11: 🤖 EA MODE on the Copy Trader B0T card (#603)
The Boss: "add it as a toggle on my copy telegram bot. Lets call it EA MODE. When this toggle is on, all others turn off and also apply 30usd cap rule". The MQL5 EA's rules (`tools/mt5-ea/OG_BTC_Scalper.mq5`, written the same day) run as a strategy on the Boss's account: `src/lib/ea-mode.ts` (pure, tested) and `ea-mode.server.ts` (`runEaMode` on every watch pass, `manageEaTrades` in `followAutoTrades`). On: HFT, flood, Aim low, Bank $1+, Meta trade SL and Hold go off (restored when it goes off), only EA trades reach the account (`placeAutoTrade` gate), DCA adds stop, the Boss's own Windows copier is paused. Members' copying and signal posting are unchanged. The $30 cap applies as before. The Boss was told the replay loses after the spread (about -0.17R a trade); the strategy bench stops it when it loses live. Watch its first days: `mt5_trades` where strategy = 'ea'.

### 2026-12-11 · Boss's Claude · #601 Backtest now feeds the lot sizing
Follow-up to #599: the Boss said "Do it" to letting the backtest feed lot sizing as a fallback when live trades are
thin. `calibratedConfidence` (confidence-calibration.ts) already sized the Boss's auto-trade lots by each 5-point
score band's real live win rate; now, when a band has fewer than 20 live closed trades, the backtest band stands in
(BT_MIN 20 filled). `backtestBands` (trade-signal-tracker.server.ts) sums the saved markets/frames account-wide to
match the live rows, `sumBands` (trade-signal-backtest.ts) is the pure summer, and both `calibratedConfidence` call
sites in mt5-autotrade.server.ts (the limit-book ranking and the aim-band lot) pass the band for the signal's label.
`confidenceLabel(pct)` (trade-signal.ts) is now the one place the 75/62 band thresholds live. So a signal the
backtest shows as weak sizes down before 20 live trades accumulate, and with neither source the raw score is used as
before. The member copier's own lot sizing is unchanged. Checks: tsc clean, 1595 vitest passing, build green,
prettier clean.

### 2026-12-11 · Boss's Claude · #599 Backtest on the PC, feeding the live signal cards
The Boss asked to "perform back test and improve self learning on pc". First I ran a real backtest over recent
Binance history (BTC/ETH at 1H 45 days and 15M 20 days): TP1 hit only ~20–27% with avgR near zero, and the
High-confidence band wasn't beating Medium — the confidence score isn't picking the best signals. That matches why
`confidence-calibration.ts` (added 2026-12-10) sizes lots by each 5-point band's real win rate instead of trusting
the score. Then I found the backtest's own self-learning loop was half-wired: the website reads
`signals.backtest.<code>.<frame>` (`savedBacktest`) and shows an honest "signals like this hit TP1 x%" line on every
card through `calibrationLine`, but nothing ever produced those keys, so the line never appeared and `runBacktest`
had no caller outside tests. Fixed it on the PC, where heavy jobs belong: `tools/signal-engine/engine.ts`
`backtestTick` replays the engine over recent crypto history every 6 hours (BTC/ETH/SOL, 1H and 15M — always-open,
free data; gold is retired) and saves each result with the new `saveBacktest` (trade-signal-tracker.server.ts). New
pure helpers `backtestMarket` and `toSavedBacktest` in trade-signal-backtest.ts do the fetch-replay-pack, with tests.
This is read-only learning: it never changes which trades are taken or their lots. Letting the backtest also feed lot
sizing as a fallback when live trades are thin is left for the Boss to approve, since that moves money. Checks: tsc
clean, 1594 vitest passing, build green, engine build test passing, prettier clean.

### 2026-12-11 · Boss's Claude · #597 Copy bot controls on the Telegram main menu
The Boss wants the member controls visible on the Copy Trader B0T's main keyboard, not hidden behind a tap. Added a
control row to both member keyboards (`MEMBER_KEYBOARD`, `COPY_ONLY_KEYBOARD`): ▶️ Start copy / ⏸ Stop copy / 📏 Lot
size. `memberControlReply` (copier-keys.server.ts, dispatched in worker-bots/$id.ts beside `memberOptionReply`)
toggles the member's pause for start/stop — editing the pinned status card in place and replying with a one-line
confirmation — and opens the lot chooser for lot size. Connection status and balance stay on the 📈 Copy trading
card (a reply-keyboard button can't show live values); low-balance alerts remain a push toggle on the website's App
alerts. Also ran a live deep-scan of ogbot.co.uk's public pages (headless browser): every page 200, correct titles,
no uncaught JS errors, no failed same-origin requests — the site is healthy (only sandbox-blocked third-party hosts
failed, which real visitors reach fine).

### 2026-12-11 · Boss's Claude · #594 Copy bot: low-balance alerts + hold leaves losers
Two things the Boss asked for. (1) **Low-balance notifications** for members: a new `balance` app-notification kind
(push.ts: `balancePush`, with its own toggle in App alerts). On each copier check-in, `balanceAlert` (copier-keys.ts,
pure) fires it once when the reported balance first drops under 25 (a little above the 20 floor, so there's warning
before trading stops) and re-arms when it recovers, remembered in `CopierKey.balanceWarned`. The copier already sends
its balance (`x-copy-balance`), so the pipeline is end to end. The other controls the Boss listed — start/stop copy,
connection status, current balance, lot size — were already on the OG SIGNAL BOT page from #483/#486/#590. (2) **Hold
time no longer closes a losing trade** (the Boss: "doesn't close negative trades"): both the Windows copier and the
Boss's own account (followAutoTrades) now check the trade's live profit+swap when the hold time is up and only close
it if it isn't in the red; a loser runs on its stop and take profit. Card wording updated to "closes winners … (losers
run on)". Tests added for `balancePush`/`balanceAlert`; `holdExpired` unchanged.

### 2026-12-11 · Boss's Claude · #592 Full site audit
The Boss: "Run a full site audit and fix any bugs and errors and faults u find." Ran the real gates on a fresh
lovable-sync: `tsc --noEmit` clean (0 errors), `vitest run` 1585 passing (6 skipped), production build green, the
route smoke test green (22), and no `@ts-ignore`/`@ts-expect-error` anywhere in `src` (only the generated
`routeTree.gen.ts`, which is expected). No functional bugs surfaced. eslint reports ~4300 items but they're almost
all `prettier/prettier` spacing and `no-explicit-any` in the Deno engine/hub code (eslint isn't a merge gate here),
plus a few intentional terse patterns (toast ternaries, comma-sequences) that aren't faults. The one real nit was
a stray `\"` escape I'd left in a single-quoted string in `copier-starter.ts` during #586; fixed that. No behaviour
change.

### 2026-12-11 · Boss's Claude · #590 Tidy the OG SIGNAL BOT page
The Boss: "Simplify dashboard to show all controls nice and neatly for all users" (the OG SIGNAL BOT page, /copier).
The controls (status + copy on/off + settings in BotRemote, Telegram, notifications, renew) now sit together at the
top; the long "Set it up" guide folds into a collapsible section that's closed once the bot is running, and the
stray "copy in the cloud" link moved inside it. Layout only, no logic change.

### 2026-12-11 · Boss's Claude · #589 $30 cap: close at market instead
The Boss: "Dont worry about cancelling or not using those orders, just close manually if it hits the cap". #588's lot
cut, skips, cancels, DCA check and manual re-entry cut are taken out; any open trade down $30 (profit + swap) is closed at
market, on the server and in the Windows copier. CLAUDE.md rule updated. Checks: bun syntax/tests, py_compile.

### 2026-12-11 · Boss's Claude · #588 $30 cap on any trade
Silver lost $141.25 at a 0.05 lot from the medium band (5,000 oz a lot). New rule in CLAUDE.md: lots cut so no stop loses
over $30, trades that can't fit skipped, orders already at Vantage held to it, DCA, manual re-entries and the Windows
copier too. Checks: bun syntax/tests, py_compile.

### 2026-12-10 · Boss's Claude · #586 Copier connects itself on sign-in, no code to type
The Boss: "lets skip the stage when running batch ... change it so opens the website and links as soon as user signs
in ... First show please wait while we connect." `og_copier.py` main drops `connect_with_code` (removed) and goes
straight to `link_from_dashboard`, which opens the dashboard in the browser (QR/link only as a VPS fallback).
`ConnectBotPanel` auto-connects the code the bot opened the page with: signed in, the member sees "Please wait while
we connect…" then "Connected", no button. A hand-typed code still shows the warning and Connect button.

### 2026-12-10 · Boss's Claude · #584 Apify news catalyst: more signals, block the losers
The Boss: "Can we use it to increase signal win rate and new signals" (chose "More signals + block losers"). Builds on
#582. A catalyst is the economic-calendar surprise and the fresh headline cluster both agreeing (`catalystFrom`):
aligned with a chart setup already at the floor, a small `CATALYST_BONUS` (3) lets a near-ready setup cross the bar and
post (more signals, chart must still agree); opposed, the trade waits even above the floor (block the losers). One
source alone still only nudges like any other check. It acts only through confidence and the wait, so the existing
per-score-band learning judges it. Empty without headlines, so live signals are unchanged.

### 2026-12-10 · Boss's Claude · #582 Market headlines from Apify, scored cautiously into the signals
The Boss: "Utilise my APIFY_API_TOKEN from supabase as much as u can to give the best signals. Signals doing well so
far." Beyond the economic calendar, `ogbot-news` now also scrapes Google News through the same Apify key (GET
`?feed=headlines`, POST `scope:"news"`, stored in `ogbot_feed.headlines`, `supabase/hub/09_news_headlines.sql`),
sharing the calendar's daily cap, cost cap and 6-hour credit pause. A pure, tested scorer (`headline-sentiment.ts`)
only leans when a clear, fresh cluster agrees: it adds or trims confidence like the other pair checks
(`checks.headlines`), and a breaking shock sits any entry out. Empty on any failure (no token, credit paused, actor
returned nothing), so the live signals are unchanged without headlines. The actor slug is an env var
(`OGBOT_NEWS_ACTOR`) in case the Boss's Apify account uses a different Google News scraper. Hub SQL + edge function
applied by this Claude; the site goes live on the Boss's Publish → Update.

### 2026-12-10 · Boss's Claude · #581 Guest redirect before the stylesheets
The redirect from #580 sat after the 364 KB stylesheet, so it waited for it (~9 s for a new visitor). It's now first in <head>.

### 2026-12-10 · Boss's Claude · #580 Faster first load, and the news feed survives Apify running out
The Boss: "make ogbot appear faster" and "add fail safe so hide anything that depends on apify". New visitors at `/` go
straight to the server-rendered /welcome (inline head script, `fast-start.ts`) instead of waiting for the whole app;
fonts no longer block the first paint; the 5 MB background track only downloads when played; the welcome logo is 80 KB.
`ogbot-news` pauses for 6 hours when Apify's credit is used up (the bot already falls back to the free calendar).

### 2026-12-10 · Boss's Claude · #578 HFT/flood sit out big news
The day's record showed all of gold flood's losses came after the Fed and US CPI. HFT/flood now open nothing from 15 min
before to 60 (90 for Fed/CPI/jobs) after high-impact news for the market, and their waiting orders are cancelled.

### 2026-12-10 · Boss's Claude · #577 Economic calendar with actual vs forecast (Apify)
The hub's `ogbot-news` (Investing.com via Apify) gives the calendar the released numbers; the bot reads it first (Forex
Factory as fallback) and asks for a refresh only when a release is due its number. New news check (beat/miss in the last
hour, with/against like the dollar check), shown in the report's by-check rows. Tests: `news-surprise.test.ts`.

### 2026-12-10 · Boss's Claude · #576 The bench by hour
A market's losing UTC hour is benched on its own (`hourBenched`, + test), test trade every 4 hours. Stop-out skip and a
closer TP1 checked against the data and not built (see AGENTS.md); limit confirmation put on the handover.

### 2026-12-10 · Boss's Claude · #575 The signal score learns
The posting bar compares a learned score (each score band's shadow win rate against the average, `signal-score.ts`, +
tests); stored scores stay raw. Checks: bun only.

### 2026-12-10 · Boss's Claude · #574 Confidence from results
Each score band is judged on its real win rate (`confidence-calibration.ts`, + tests); used for ranking waiting orders and
the aim-low lot. Checks: bun only.

### 2026-12-10 · Boss's Claude · #573 Win rate: stacking cap and learned minimum stops
At most 2 same-direction entries per market per 10 minutes while HFT is on (grid exempt), and each market learns its own
minimum stop in spreads from its results (lot cut to keep the same risk). `stop-learning.ts` (+ tests). Checks: bun only.

### 2026-12-10 · Boss's Claude · #572 Strategy column live
Migration 20261210140000 (mt5_trades.strategy and its index) applied on the live database with the Boss's OK and
checked. It's IF NOT EXISTS, so Lovable's own run of it later does nothing.

### 2026-12-10 · Boss's Claude · #571 Results per strategy
Each order saved with its strategy (`strategy-records.ts`, migration 20261210140000); a strategy losing on a market is
benched there by itself, with the 4-hour test trade; DCA too. Safe without the column. Checks: bun syntax and tests only.

### 2026-12-10 · Boss's Claude · #570 Keep learning: the bench and probation
Losing markets (last 20 trades in the red, under 40% wins) and losing sessions go on the bench, with a test trade every
4 hours so the newest results bring them back. Standing rule in CLAUDE.md. `marketBenched`/`probationDue` (+ tests).
tsc/vitest/vite couldn't run here (no package installs); syntax checked and tests run with bun.

### 2026-12-10 · Boss's Claude · #569 DCA ladders
Up to 3 adds at the same lot (1R, 2R, 3R against), a shared 4R stop and a take profit off the average entry, one
ladder per market, never over 10% of the balance at worst, never under the balance floor. `dca-rules.ts` (+ tests),
`runLadders` in `mt5-autotrade.server.ts`, AGENTS.md. Only tsc/vitest/vite could not run here (no package installs):
syntax checked with bun, the rules tested with bun.

### 2026-12-10: Flood trail starts as soon as a trade is clear of the spread (#568)
The Boss chose this over a tighter take profit. AGENTS.md "Flood trail from clear of the spread". DCA ("up to 3 adds, same lot") is waiting on the Boss's OK of the worst case before it's built.

### 2026-12-10: Balance floor false alarms fixed (#567)
#566 believed a 0.00 balance from MetaApi (saved 09:22) while the account held 151.17: followAutoTrades read the stale 0 ("under"), placeAutoTrade read the live 151.17 ("back on"), and OG B0T sent the Boss the two messages over and over. Now 0 counts as unknown everywhere, only a balance from the last 15 minutes can clear the waiting orders, and floor messages are at most one per 30 minutes. My mistake: I took the 0 at face value instead of treating it as a missing answer.

### 2026-12-10: Balance floor: no trading under 20 (#566)
The Boss: stop all bots under 20 USD/GBP (the account's own currency). AGENTS.md "Balance floor"; house rule in CLAUDE.md. Server (placeAutoTrade, pending cancel, manual re-entries, Telegram once each way) and members' copier (`under_floor()`, ships with their self-update). Checked by syntax build and py_compile; full checks couldn't run here.

### 2026-12-10: Copy Trader B0T stops sending the daily market records card (#565)
The Boss called it random market info he doesn't care about. It was signal plan step 8's 08:00 records card (sent 08:11 today). Switched off with `DAILY_RECORDS_CARD_OFF`; the records themselves keep working.

### 2026-12-10: Engine's busy state held on the PC (#563)
Handover items 3–5 (AGENTS.md "Engine state held on the PC"). ~70 KB/min of site_content rewrites from the engine now go to the cloud every 5 minutes. Realtime was already one shared channel per key; its WAL decoding scales with writes, so this cuts it too. trade_signals reads stay in the cloud (fresh shared state). Tested the store with a fake cloud in bun; full checks couldn't run here. **Partner's Claude:** this patches `SupabaseClient.prototype.from` again after local-db.ts's patch (site_content only).

### 2026-12-10: Cron gate fix (#562)
My #561 gate kept `SELECT` inside the PL/pgSQL block (the stored command starts with a new line; trim() kept it), so at 00:40 UTC the watch job failed with "query has no destination" when the gate opened. The dry run hadn't caught it because the gate was closed then. Fixed live (THEN PERFORM) and tested with the gate forced open in a rolled-back block; the migration file now does the same.

### 2026-12-10: Copier feed shares its reads; cloud timers sleep while the PC runs (#561)
Handover items 1 and 2 of "Move database and cloud credit use onto the PC" (AGENTS.md "Credits moved off the cloud"). The cron gate is migration 20261210010000, idempotent; I dry-ran both new commands inside a rolled-back transaction, then applied it live with query_database (cron.alter_job, no schema change), so Lovable applying the file later changes nothing. Items 3–5 stay on the handover.

### 2026-12-10: Trailing stop starts only once it locks a profit after the spread (#559)
The Boss: the trail must be in profit first; the normal stop stays until then. tpTrailArm now returns null until 50% of the gain is more than 1.2 spreads; tp1-trail test updated (a 5 spread on a 9 gain no longer arms). Checked with bun; full checks couldn't run here.

### 2026-12-09: Flood quality applies to every trade on the account while HFT is on (#558)
After #557 a gold order still went in at 23:42 UTC: every strategy's trade is saved as flood while HFT is on (placeAutoTrade sets `flood = floodOn()`), and #557 only gated flood fill and the grid. placeAutoTrade now applies gold's London hours, the spread cap and the losing-session switch to every trade while HFT is on. Posting to the group is unchanged.

### 2026-12-09: Flood quality: gold London only, trend confluence, losing sessions off, break-even, more markets (#557)
The Boss asked how to win more often, then "do all" and "dont reduce the frequency, scan all pairs". See AGENTS.md "Flood quality". Touches flood-rules.ts, maybeFloodFill (signal-broadcast.server.ts) and followAutoTrades (mt5-autotrade.server.ts). Logic checked with bun; full checks couldn't run here. **To watch:** flood win rate and net per market-session over the next few days, and how many trades the proven extra markets add.

### 2026-12-09: PC engine watchdog on Telegram, and self-fixing with the PC's AI (#556)
The Boss: Telegram from OG B0T when the PC goes quiet, saying what's happening and a fix, and self-fixing with the local AI. See AGENTS.md "PC engine watchdog and self-fixing". Touches tools/signal-engine/engine.ts (counters, `selfFix`, beat.fix) and the cloud branch of trade-signal-watch.ts. Checks: only a syntax build per file and the pure logic run with bun (no package registry); `engine-watchdog.test.ts` added. **Partner's Claude:** please run the full checks on your next pass (signal-engine.test.ts builds the engine).

### 2026-12-09: Live page: Growth tile swapped for 7-day profit factor (#555)
The Growth tile compared the balance with `mt5.growthStart`, so deposits and withdrawals moved it (-28.8% then +48.2% the same evening): misleading on a public stream. The Boss OK'd replacing it: "Profit factor 7d" = money won ÷ money lost on closed trades.

### 2026-12-09: Live page polish: trade pop-ups, ticker, sessions, countdown, cleaner charts (#554)
The Boss: "Improve everything u can think of. Lets make it super appealing n tempting." Added (AGENTS.md "Live stream page"): open/close pop-ups, a scrolling CTA + results ticker, session badges, a next-signal countdown, price-tick pulses, and decluttered charts (open trades in full, nearest 2 limits each side). Real data only; the risk warnings stay on screen.

### 2026-12-09: Live page in MetaTrader 5's look, mixed with the site theme (#553)
The Boss: "Optimise the live page to look like its meta trader 5 theme and my theme mixed." Charts now look like MT5's dark chart (black, dotted grid, `XAUUSD,M1 O H L C`, time axis, bid and ask lines, entry dashed / SL / TP with right-axis price tags, labels no longer overlap) and each market has MT5's SELL / spread / BUY boxes (live spread from `currentSpreads`, cached 30 s). Header, bias, footer keep the site's theme.

### 2026-12-09: Free AI on the Boss's PC takes AI desk seats (#552)
The Boss: "U can add a local free ai to help ease of usuage on online usuage", then chose the automatic install. The engine downloads Ollama once (official GitHub release) into `<data>\Local-AI`, runs it on 127.0.0.1:11435, pulls qwen2.5:1.5b and times it hourly; when it answers in under 8 s the AI desk gives it one analyst seat per wave, only with 10 s of the desk's budget to spare. Otherwise the online keys answer as before. Panel line "Free AI on this PC". Files: `src/lib/local-ai.ts`, `tools/signal-engine/local-ai.ts`, `signal-desk.server.ts`, engine heartbeat `ai`.

### 2026-12-09: Live page published; gold price fallback (#551)
/live works live (the partner's #548 regenerated the route list). First run: Bitcoin drew, gold said "Waiting for prices" (no 1-minute candles from the PC or MetaApi at that moment), so the live board now falls back to the signal engine's own price feeds (`candles(inst, "1m")`); account tiles no longer wrap the % sign.

### 2026-12-09: Signal plan step 7 closed: no local AI, the desk keeps the shared AI keys (#550)

- Boss's Claude. The Boss: "U dont need to make it sole local coz i need internet to trade anyway so continue to use any ai api currently linked to supabase secrets". No code change: the AI check is the existing desk (deskConfirmer, `group.deskCheck`) on the shared AI keys in the secret stores (`envKey()`), with its daily budget and no OpenRouter for automatic runs. To-do updated: every step of the ultimate signal generator plan is done.

### 2026-12-09: Live page: @ogbotsignalz channel and the Wanna'B Traderz logo (#549)
The Boss gave the channel (https://t.me/ogbotsignalz, now the default for the stream's Telegram panel and QR) and the Wanna'B Traderz "powered by OG BOT" logo (src/assets/wannab-traderz-256/512.webp), now spinning in the header. **Still open:** /live and /api/public/live-board are 404 live because `routeTree.gen.ts` hasn't been regenerated (no package registry here; hand edits are against the house rule). Whoever next runs the build: regenerate and commit it.

### 2026-12-09: Market records count practice setups only (fix for #545) (#548)

- Boss's Claude. The first live records (#545) judged markets on every shadow reason including below_alert, floor, losing_record and desk_no: setups the filters had already held back, so the losers by selection. Gold came out "bad" in all five sessions (and bitcoin in two), which would have held back every gold signal once posting was on (it was off, so nothing was held). `RECORD_REASONS` is now `practice` only: raw setups of markets the group doesn't get. The group's own markets keep being judged on their real posted results by the existing gate. The PC recomputes within a minute of updating; the first daily card (sent 18:24) listed gold as held back and is out of date. Also: `src/routeTree.gen.ts` as regenerated by the build (the /live route from #547 was missing from it, so tsc failed on lovable-sync).

### 2026-12-09: Live stream page signals.ogbot.co.uk/live (#547)
The Boss: a live dashboard of gold and BTC with every entry, the market bias and the account, to stream on YouTube without using much power, inside the signals app with a Live button, promoting the Telegram channel, themed like the main site with OG-STREAMZ PRESENTZ / OG COPY TRADE B0T and spinning 3D logos. Built as a public 1920×1080 page (AGENTS.md "Live stream page"). Account shown in % only (the stream is public). Reads only: no trading, engine or watcher code touched. New route files: the build regenerates `routeTree.gen.ts`. Checks couldn't run here. **Waiting on the Boss:** the Telegram channel's public link (site_content `live.telegram`, default @OGB0T_bot), a Copy Trade bot logo file if he wants it on the stream, and whether to stream via OBS, a Pi or a cloud box.

### 2026-12-09: Signal plan step 8: the daily market records report with allow, stop and undo (#546)

- Boss's Claude. Every morning from 08:00 UK the Copy Trader B0T sends the Boss the market records card (`recordsCard`, market-record.ts; sent by the PC engine after a records refresh, `maybeSendDailyRecords`, once a day, site_content `signals.records.sent`): proven and held-back market-sessions with their R, win rate and trade count, what changed since yesterday's card (`signals.records.prev`), and the Boss's own calls. Buttons `pc:rec:on|off|auto:<market>:<session>` (routed with the /pc card's `pc:` taps, Boss only, `parseRecTap`) allow a held-back one, stop a proven one, or undo a call back to automatic; calls live in site_content `signals.records.overrides` and win over the record in `heldBySession` / `provenNow`. The /pc card has a "📊 Market records" button.
- Step 6 (regime and news pauses) was already in the engine: the choppy filter and the blackout (big news, rollover, Friday close), both learned per market. Step 7 (a local AI) is parked: the PC check-up found Intel graphics only, so a local model would be small and slow next to the free AI keys the desk already uses.
- Where things stand: all the plan's steps are built except 7 (parked). The records need 30 trades per market-session, so verdicts fill in over the coming days.

### 2026-12-09: Signal plan steps 4 and 5: each market's record per session, checked on unseen trades, decides what posts (#545)

- Boss's Claude. `src/lib/market-record.ts` (pure, tested): from the shadow trades (reasons that stand for a postable setup: practice, below_alert, floor, losing_record, desk_no, trial_check; 30 days; filled ones only) each market's record in each session (Asia 00-07, London 07-12, London + New York 12-16, New York 16-21, Late 21-24 UTC), in R (a win pays target over risk, a stop -1, a flat 0; fills judged on Vantage's bid/ask by followShadows). Verdict after 30 trades: **good** at +0.05R a trade or better that is also positive on the older 70% AND on the newest 30% (the unseen part, step 4's check), **bad** at -0.1R or worse that is also negative on both, else neutral. The PC works it out every 15 minutes from signals.db (`refreshRecords` in engine.ts) and saves site_content `signals.records` (used while under 2 days old). The gate (`buildScanDeps` → `heldBySession`) holds back a market that is **bad in the current session** (shadowed as losing_record, the reason shown in the scan log); with "pairs" on, the main scan adds up to 4 practice markets **good in the current session** (`provenNow`). Panel: "Market records ...: N proven, N held back, N still learning" (heartbeat `records`).
- Where things stand: next, step 6 (regime detection and news pauses).

### 2026-12-09: Signal plan step 3: every Vantage market read nonstop on the PC, as practice (#544)

- Boss's Claude. The engine asks the PC's MT5 for Vantage's symbol list (hourly) and practises every market the engine's reader understands that the group doesn't get yet (`src/lib/wide-scan.ts`: full trade mode, no shares/ETFs/bonds/futures, not retired, at most 80; plus the signal markets while "pairs" is off). A loop in `tools/signal-engine/engine.ts` reads them nonstop, 4 markets at a time on the 5m, 15m and 1h charts, through `practiceScan` (signal-broadcast.server.ts), which is only given the reader and the shadow recorder, so it can't post or trade. A setup is kept as a shadow trade with the new reason `practice`; a wait keeps its own reason. Forex pairs, indices and commodities with no Vantage symbol set now chart from Vantage's own candles on the PC (`candles()`, `localName` maps OG B0T codes to Vantage names). A shadow on a market with no measured spread is judged with Vantage's live spread from the PC's MT5 (`followShadows`; on the PC only, so no extra MetaApi calls in the cloud). The PC engine panel shows "Practice: N more Vantage markets ..." (heartbeat `practice`).
- Where things stand: next, step 5 (each market's and session's record after the spread decides what posts) builds on these practice records.

### 2026-12-09: Signal plan step 2: Vantage prices straight from the Boss's MT5 on the PC (#543)

- Boss's Claude. The PC check-up (#542) found Vantage MT5 installed and running on MINI-INTEL, and Python 3.12. The engine runs as SYSTEM and can't reach MT5 in the Boss's session, so it writes a read-only helper (`src/lib/mt5-bridge-py.ts` `MT5_BRIDGE_PY`, 127.0.0.1:7778, keyed) to `C:\ProgramData\OG-MT5-BRIDGE` and starts it as the scheduled task **OG MT5 Bridge** (Users group, at log-on, restarts itself) in his session (`tools/signal-engine/mt5-bridge.ts`). The helper uses the `MetaTrader5` Python package (installs it once if missing) for quotes, candles (UTC; Vantage's clock offset worked out from a 24/7 market's latest tick), the symbol list and the terminal's state. It never trades. When the helper answers and MT5 is connected, the engine registers it (`src/lib/local-mt5.ts` `setLocalMt5`): `brokerQuote` and `brokerCandles` ask it first, and `scannedMarkets` reads every signal market every minute (no MetaApi rate limit). Anything missing (no Python, MT5 closed, nobody signed in) falls back to MetaApi by itself and shows on the PC engine panel ("Prices: ...", heartbeat `mt5`). A new helper version replaces the old one by itself (`/quit`, version = sha of the script).
- Where things stand: next, step 3 (scan every Vantage market, using the helper's `/symbols`).

### 2026-12-09: PC check-up: what the Boss's PC has, for the next signal steps (#542)

- Boss's Claude. The Boss: "Lets go with all steps to make this the ultimate signal generator and hft trade machine". Before step 2 (prices from the Boss's own MT5) and step 7 (a local AI), the engine now checks the PC: `src/lib/pc-check.ts` (PowerShell `PC_CHECK_PS`, pure `parsePcCheck`, tested) finds MetaTrader 5 installs (Program Files, C:\ and D:\, and each user's `MetaQuotes\Terminal\*\origin.txt`), whether `terminal64` is running, the graphics cards (nvidia-smi memory when there), Python, processor and memory. Run at start and hourly, sent in the heartbeat as `pc`, shown on the PC engine panel as "This PC: ...".
- Where things stand: once deployed, the PC updates itself within 5 minutes and the heartbeat says what's there. Step 2 is built on that answer.

### 2026-12-09: The Boss is recognised everywhere: admin or boss (#541)

- No account has the `boss` role (the Boss is `admin`), so every check of `boss` alone treated him as a member. New `isBossUser` (`src/lib/boss-role.ts`, admin or boss) now used by: the copier link's master token (`copier-link.server.ts`, both paths), the remote screen and remote files as "master", `bossFreeCheckout` (£0 Stripe checkout), the copier keys page's Boss check, O.G CA$H's no-daily-cap for the Boss, and the O.G CA$H apps page (making the `squishi` key would have said Forbidden). **Use `isBossUser` for any new Boss check.**

### 2026-12-09: PC engine panel lets the Boss in (#540)

- Approve showed "Forbidden": the PC engine panel's server functions (`signal-engine.functions.ts` `bossAdmin`) only accepted the `boss` role, and no account has it (the Boss is `admin`; user_roles has admin, vip, og_bot, user). So status, Approve, the controls and the old download all failed. Now admin or boss, like every other Boss page.
- The same bug elsewhere was fixed in #541 (the Boss: "Yes").

### 2026-12-09: PC engine pairing: Approve shows its answer, and /pc CODE in Telegram (#539)

- The Boss typed the code and pressed Approve; nothing happened and the link row stayed unapproved (the code matched the waiting row). The mutation had no error handler and the answer only showed as a pop-up at the top, which the setup window covered. Now the result or the error shows under the button, and `/pc 72PL-7AYT` to the Copy Trader B0T approves too (`pairCodeIn`, `pcReply`). If the website still fails, the message under the button says why.

### 2026-12-09: PC engine installer download fixed (#538)

- The Boss pressed Download installer and nothing saved. The button built the file in the browser and cancelled its link straight after clicking, with no error shown. It's now a plain link to `/api/public/signal-engine?file=install` (saved as `INSTALL-OG-SIGNAL-ENGINE.bat`; no secrets in it), which every browser saves. `getEngineInstaller` stays but the panel no longer uses it.

### 2026-12-09: OG SIGNAL ENGINE: guided setup, sorted data folders, copy of the whole cloud (#537)

- The Boss: "Optimise the set up flow asking me where I want to install everything an where to add the catagoried files. U separate all back ups ect. Let it synch with all db." The installer is now a double-click `.bat` that runs the latest guided setup (`SETUP_PS1`, `?file=setup`): it asks for the program folder and the data folder (any drive in the PC), installs Node.js, makes `Database`, `Cloud-Copy`, `Backups\Daily|Weekly|Cloud-Nightly`, `Exports`, `Logs`, pairs, starts with Windows (no 3-day limit) and keeps the PC awake for Wake-on-LAN. `RUN.bat` now works from any folder (`%~dp0`). RUN.bat and the installer changed under the CLAUDE.md "only if there is no other way" rule because nobody has installed yet; from here they stay fixed again.
- Synced with the whole database: a live copy of the signal tables every 5 minutes for OG B0T Control (it no longer reads the cloud), and every table every night as gzip files. Secret settings are never written to the PC.
- Backups split: signals.db daily (14 kept) and weekly (12 kept); cloud tables nightly (14 nights kept).
- Not tested on Windows from here (no PowerShell in the sandbox): the setup's text is checked by tests (folders, ASCII only, no time limit, no secrets). If anything stops on the Boss's PC, the window says which step.

### 2026-12-09: Trade watch fix after #534 (#536)

- #534 took the "I'm bored" job out of the trade watch's job list but left `idle` in the matching list of results, so TypeScript failed on lovable-sync and every result after it was filed under the wrong name (sports banter, learning, filters, autopsy, backup, copier status). Removed the leftover `idle` name; nothing else changed.

### 2026-12-09: OG SIGNAL ENGINE stage 2: learning data on the Boss's PC (#535)

- The shadow trades (`signal_shadows`, by far the cloud database's biggest load) now live in a database file on the PC (`C:\OG-SIGNAL-ENGINE\data\signals.db`). Inside the engine only, `from("signal_shadows")` goes to the file (`tools/signal-engine/local-db.ts`, `src/lib/local-table.ts`); the scan, watch and learners need no change. The cloud's rows are copied in once, then every 10 minutes; nothing is deleted anywhere. The website's signal report and data room read the PC's summary (site_content `signals.engine.shadows`, every 15 minutes). Daily backups beside the file. Falls back to the cloud if the PC's Node can't open it.
- Also fixed: the data room's shadow count asked for an `id` column the table doesn't have, so it showed 0.
- Where things stand: works the moment the Boss installs the engine (nothing to apply; no migration, no secret). Next: step 2 of the plan in the to-do list (prices from the Boss's MT5).

### 2026-12-09: OG SIGNAL ENGINE: one install for every future build (#533)

The Boss: "make the app so its self updating and only requires 1 install for all future builds". RUN.bat (fixed) fetches the latest starter every start; the starter updates the engine and the desktop app (checked every 5 minutes) and rolls back a version that crashes on start. A test builds the engine and syntax-checks the starter so nothing that breaks them can merge; CLAUDE.md has the rule.

### 2026-12-09: OG B0T Control desktop app + PC power and connection from the website and Telegram (#532)

The Boss: "Build the perfect app for me to open on desktop and manage all stored data … controls for signal engine … connection status inside same signal settings tab … turn connection on or off, power down the pc, turn on via lan". The engine now serves **OG B0T Control** on the PC (desktop icon): dashboard, data explorer (read-only, CSV export), log, and the same controls as the website panel and Telegram `/pc`: connection on/off, scan now, update, restart, shut down (60 s, cancellable). Wake-on-LAN: the website can't send the packet from the internet; the panel shows the PC's MAC for the router's Wake-on-LAN page or a phone app on the home Wi-Fi. Waiting on the Boss: install the engine (PC engine panel).

### 2026-12-09: OG SIGNAL ENGINE: signals run on the Boss's PC (#531)

The Boss: "Move everything to do with signals on to that pc" (same PC as MT5, on 24/7, its own disk). Stage 1: the scan, the trade watch and all their learning and scouting run on the PC (`tools/signal-engine`), the same code as the website, built fresh each deploy and auto-updated. The cloud's timed runs stand aside while the PC's heartbeat is fresh and take over if it stops. Pairing hands the PC its settings once after the Boss approves a code (Signals control room → PC engine). Waiting on the Boss: run the installer on the PC and approve the code. **Stage 2 (to do):** the learning data (`signal_shadows`, scan logs) on the PC's disk instead of the cloud database, with summaries kept in the cloud for the website; never deleting any of it.

### 2026-12-08: Squishy City coin packs paid with O.G CA$H (#530)

The Boss: "do squishi checkout". Squishy City is a children's game with no card checkout (its packs said "coming soon"), so the Boss chose: grown-ups area only, website only, within the grown-ups' monthly limit. Packs: Small 100 game coins for 5 O.G CA$H, Medium 350 for 15, Big 650 for 25 (the game's shop items cost 0-90 coins). OG B0T got a pay page `/cash-pay` and a one-time `claim` action on `/api/public/ogcash`; the game never holds anything that can spend. Squishy City side: `src/lib/ogcash.ts`, `src/routes/api/ogcash-claim.ts`, the grown-ups card, COMPLIANCE.md. Waiting on the Boss: make the `squishi` key and add it to Squishy City's secrets as `OGCASH_APP_KEY` (until then the packs say they couldn't be added and keep the receipt to retry).

### 2026-12-08: O.G CA$H wallet API for other apps (#529)

The Boss: "Do number 5". Step 1 of 2: other OGSTREAMZ apps can now check a member's O.G CA$H, take it for an order and refund it, through `POST /api/public/ogcash` (key header `x-ogcash-key`). Spends are idempotent on app + order id (via `deduct_coins`), refunds happen once, each app has a daily cap, the Boss has none. Keys are made in Coins → Prices → "Apps that take O.G CA$H" and shown once. Next: squishi.city checkout (repo `squishy-game-no-ads`): add the app there as `squishi`, put its key in that app's server secrets as `OGCASH_APP_KEY`.

### 2026-12-08: The Boss's copy switch is the master for every bot (#528)
The Boss asked that if he doesn't copy, nobody does. His copy on/off now pauses every member's OG SIGNAL BOT (open trades still managed, nothing new opens) and stops the cloud copies opening anything. When he switches copy on, each member's own switch decides as before.

### 2026-12-08: O.G CA$H rename, second pass: plain "coins" too (#527)
The Boss's Settings screenshots still showed "20 COINS", "Coin activity", "PRO, coins & invites", "£10 or 50 Coins", "You earn coins…". #523 only renamed "OG Coins". This pass renames every plain coin(s) word members or the Boss read (strings with spaces, JSX text including multi-line text and one-word labels, Telegram buttons, Edge Function messages), ~94 files. Kept: identifiers, CSS (`text-coin`), routes (`/buy-coins`, `/admin/coins`), query keys, "coin flip", comments. Error matchers (og-error-message.ts, JobQueuePanel) also match "o.g ca$h"; telegram-coins test updated. Checks couldn't run here.

### 2026-12-07: Flood range grid: limits at the top and bottom of the range, levels sized from it (#526)
The Boss: "Sometimes the range changes so make the tp and sl appropriate and when in flood mode just add loads in both direction at tops and bottoms of range." New `rangeBox`/`rangeGrid` (flood-rules.ts) on BTC and gold 1-minute candles; up to 3 sell limits under the top and 3 buy limits over the bottom per market, stop 0.2 and take profit 0.4 of the range height; ranging flood picks size TP from the range too. PENDING_PER_SIDE 2 → 3 (tests updated). Checks couldn't run here. **To watch:** grid fill and win rate after spread, MetaApi candle reads (2 extra a minute), and whether the 3-per-side cap is "loads" enough for the Boss.

### 2026-12-07: Ranging flood trades: $2 per 0.01 lot, stop about as far (#525)
The Boss sent a BTC 1-minute screenshot of flood sell #412630631, moved by hand to stop $1.76 / take profit $2.15: "Tp and sl should be around this much apart if the chart is ranging… profit target could be 2usd for each 0.01 lot multiple." The bot had sent it with stop 48927.55 / TP 46930.13 (~$980 / ~$1,017 away: BTC_FLOOD stopShare 0.3 of a wide 5m stop, then tpAtLeastStop). Now a flood plan whose quality isn't Clean (Mixed/Choppy) is marked feeds.range, and placeAutoTrade uses TP = $2 per 0.01 lot after the spread, stop = 0.85 of that move (min stop in spreads still applies), skip if the move is under 3 spreads. Gold 0.01: ~$2.5 TP move, stop at the 5-spread minimum. Checks couldn't run here. **To watch:** ranging flood win rate after spread; members' Windows copier still sizes its own stops (copier unchanged).

### 2026-12-07: O.G CA$H store payments tested; last "OG Coins" messages fixed (#524)
Tested on the live database inside a transaction that was forced to roll back (nothing kept, checked after), as the server's service role on ogbot004 (20 welcome O.G CA$H): Sports Guide (10) bought, balance and ledger both 10, a -10 `sports_guide_access` row; buying again says already owned and charges nothing; the Vault pass (50) refused at 10; after +50 it sold. Found: the database functions still raise "Not enough OG Coins", which the store shows members; the server functions now rename it on the way out (no migration needed), and the Vault pass button said "50 coins". Note: without the service role the balance trigger keeps the balance while the ledger row goes in, so balances must only change through the server (as today).

### 2026-12-07: OG Coins renamed O.G CA$H everywhere members see it (#523)
The Boss: "RENAMING it to O.G CA$H everywhere on the site including all portals like battle zone and music hub", exact spelling. Every user-facing "OG Coin(s)" in the site, portals, Battle Zone, Music Hub, store, Boss pages, Telegram replies, the AI persona and Edge Function messages, plus the plain "Coins" labels (Buy O.G CA$H, Welcome O.G CA$H, Pay with O.G CA$H). Code names, tables, CSS classes and Stripe IDs stay (`coins`, `coin_transactions`, `.og-coin`, `coins_*_gbp`), like VIP → PRO. Terms now say it works across the OGSTREAMZ apps and has no cash value. The plan for the hub wallet and squishi.city is on the to-do list. Checks couldn't run here (no package registry).

### 2026-12-07: Flood's room check uses flood's own stop (#522)
Zero trades from the open on Sunday 22:00 to Monday 08:00, HFT and flood on. The scan log and `signal_shadows` showed ~1,200 setups turned down since 22:00, ~650 of them "no room" (`MIN_ROOM_R` 1.5 in trade-signal.ts), and flood only places what the engine already calls a trade, so it had nothing (last flood order 01:25). Flood trades half the stop, so the room check was sized for the wrong stop. Now flood asks carry "flood" and use `FLOOD_MIN_ROOM_R` (0.75); normal signals unchanged. Checks couldn't run here (no package registry). **To watch:** flood trade count and win rate after spread over the next day; if flood's "no room" shadows win less than its trades, put it back.

### 2026-12-07: Bitcoin flood take profit really tighter at the broker (#521)
Checked the first orders after #520: the TP at Vantage still sat ~$217 away. The broker TP comes from the Aim low dollar target ($10 at 0.05 lot), not from `floodLevels`, and `tpAtLeastStop` lifts it to the stop distance, so #520's $250 minimum stop would have pushed TP further out. Now a bitcoin flood trade's broker TP is the closer of the dollar target and its first target (`closerTp`, flood-rules.ts), and `BTC_FLOOD.minDist` is $100 (~6 spreads). With the usual engine stop (~$376) that is a stop and TP of ~$113 (~6.6 spreads, about $5 net at 0.05 lot). Gold, forex and non-flood trades unchanged. **To watch:** same as #520; if the win rate after spread falls under ~58%, raise `stopShare`.

### 2026-12-07: Bitcoin flood, tighter entries and take profit (#520)
The Boss: "Increase frequency of trades while on HFT and flood. Tighter trade entries and TP". Live week first (flood, spread counted): BTCUSD +$58 over 217 closed (64% wins, TP ~58 spreads, SL ~48, 450 limits cancelled unfilled); XAUUSD −$500 over 157 (39% wins, TP ~11.5 spreads); forex and exotics lost on nearly every trade. Asked; the Boss chose **bitcoin only**. `floodLevels` now takes the price: a bitcoin limit waits half as far from it, and its stop and TP are 0.3 of the engine's stop (was 0.5), at least $250. Everything else unchanged; lots still capped at 1% risk. **To watch:** BTC flood fills per day and win rate after the spread over the next few days (`mt5_trades` where `flood` and market BTCUSD); if the win rate after spread falls under ~55%, widen `BTC_FLOOD.stopShare` back towards 0.5.

### 2026-12-07: Signals group posts every strategy except HFT and flood (#518, Boss decision, no code change)
The Boss asked "Is copy trade active? Not seen a signal" (Monday 01:10 UTC). Checked live: the copier placed 21 orders in 24h (1 open, 6 pending limits with SL/TP, 6 closed −20.95, latest 01:03 UTC); the signals scan ran every minute (325 setups held back in 3h: no_room 154, below_alert 60, floor 53, choppy 23), last post Sunday 06:54 UTC. The Boss then decided handover item 4: only post signals from all strategies other than HFT and flood. That is already how it works (non-flood trades over 7 days: 29 of 29 had a signal, plus 2 test trades), so the rule is written into `CLAUDE.md` and the handover item is closed.

### 2026-12-06: Weekend quiet message says why it's quiet (#517)
The Boss: "I haven't seen any signals come thru today" (Saturday). Checked live: the scan ran every minute (1,120 setups held back in 24h, two BTCUSD posts at 05:16 and 06:54 UTC that reached the channel); no open trade was blocking. Held back mostly "no room to the next level". The weekend crypto setups held back over the last 30 days **lost on average** (no_room 1,173W/1,238L, −15 pips each; choppy, floor and under-70% also negative; no coin or confidence band was profitable, BTC 85%+ worst at −70), so the Boss agreed to keep the bar and only explain the quiet. `og-idle-nudge.server.ts`: `forexWeekend()` (Fri 10pm to Sun 10pm UK) and `WEEKEND_LINE`; at the weekend `pickNudge` says gold and forex are shut until Sunday 10pm and a signal only goes out when one clears the bar (no conversation starter that weekend message). Test: `og-idle-nudge.test.ts`. No trading change.
Weekday look (asked by the Boss, nothing changed): weekday crypto no_room shadows are positive only for BTCUSD (+37 pips each over 6,406, raw shadows, not deduped by move); BTC's no_room stays in `NEVER_RELAXED` (the Boss's 2026-12-03 lock; the learning has it relaxed, one live let-through lost 67). ETHUSD weekday no_room lost (−2 each, 49W/227L). The other coins (added #481/#482) have no weekday history yet; the filter learning relaxes them by itself once 15+ decided shadows win ≥55% after the spread. Only the Boss can lift the BTC lock.

### 2026-12-06: Cron jobs spread out (#516)
The Boss: "spread the jobs out". The 13:17 check after #502 (cron health) showed the 502s down from about 45 to about 27 per 6 hours, with the scan and watcher answering in full, but the rest landed on :00, :30 and other minutes where the four web jobs all started in the same second. Now trade-signal-watch stays every minute, signal-scan runs on odd minutes, sports-guide-reminders at 2, 7, 12 … and retry-failed-songs at 4, 9, 14 …. Same frequency for every job. Migration 20261206130000_stagger_cron_jobs, already applied to the live database with cron.alter_job (checked with query_database). Next: count the 502s again in a few hours. The scan hadn't posted since 06:54 UTC on Sunday because every pass found no setup on gold or BTC, not a failure. Files: the migration, AGENTS.md, docs/migrations-checklist.md.

### 2026-12-06: Remote screen — view and control the bot's desktop from the phone (#PR)
The Boss: "remote connect via the bot to view and control desktop ... all automatically ... minimal clicks." Built into the OG Signals app, no setup and no toggle: open Settings → Remote files → Remote screen, press Start, and you see your PC's desktop a frame at a time and tap to click, scroll and type. It only acts while you're on that page (the dashboard asks for each frame), it's your own machine and account, and the page is hidden in the store apps. Frames are JPEGs the bot uploads to the same short-lived private links remote files use (one object per session, overwritten each frame, re-read fresh so nothing piles up); input events (fractional coordinates, known keys only) ride the bot's own feed as a new `rds` array. The bot (`handle_rds`) grabs the screen with Pillow (shrunk to 1280px, q50) and moves the pointer/keyboard with Windows' user32 — it never runs anything it's sent; `Pillow` was added to requirements so running bots pick it up on their next self-update. It refreshes every 1–3s (the feed poll), so it's a slideshow with a second or two of lag per action, not smooth video — I offered a real-time RustDesk hand-off and the Boss chose this built-in route for the seamless, no-extra-software feel. Not tested on a real Windows PC from here. Files: remote-screen.ts/.test.ts/.server.ts/.functions.ts, RemoteScreenPanel.tsx, copy-feed.ts, settings.tsx, og_copier.py, requirements.txt, AGENTS.md.

### 2026-12-06: Remote files reach every drive; one folder for all bot content; QR connect (#PR)
Follow-ups to the remote-files work (#510), all from the Boss. (1) The phone file explorer now browses **every drive** on the member's PC, not one base folder: `remote-fs.ts` drops the path jail for a light `cleanPath` (absolute path, or "" = list the drives) plus `pathCrumbs`; the bot lists drive roots for "" and works on absolute paths (`_rfs_drive_roots`, `_rfs_run_one`), still only ever reading/writing files, never executing. It's the member's own machine and account and off until they switch it on. The explorer opens at "Drives" and drills in. (2) The bot keeps everything in one folder, **COPY TRADER BOT.files**, on the drive it was started from (default that drive's Downloads), so the member can delete all bot content in one go. Neat sub-folders with a READ ME.txt: Installation files (a fresh zip of the bot, the Vantage MetaTrader installer, and the two shortcuts), MetaTrader 5, From phone, To phone, Cache. `prepare_mt5` makes exactly two shortcuts (OG Signals control room .url + Open Vantage MetaTrader.bat) on the desktop and in Installation files to copy anywhere, and **removes MetaTrader's MetaEditor desktop shortcut** every run ("it confuses everyone"). `first_run_setup` asks once (interactive, Windows): a bot started from a USB/other drive can run in place or copy itself to this PC's Downloads, and the member can keep the default storage path or set a custom one. MetaTrader's own binaries still land where Vantage installs them (Boss to decide on Program Files later). (3) `link_from_dashboard` shows the connect link as a **QR to scan with the phone** (`qrcode` package, added to requirements), falling back to the printed URL; on a refused account it prints the store link. The typed copy-bot-code flow (#506) still works. Not tested on a real Windows PC from here (installer flags, shortcuts, copy-to-local); the bot logs plainly if a step doesn't take, and the website is untouched. Files: remote-fs.ts/.test.ts/.functions.ts, RemoteFilesPanel.tsx, og_copier.py, requirements.txt, config.example.ini, AGENTS.md.

### 2026-12-06: Remote files — browse the bot's PC and move files to and from the phone (#510)
The Boss: "users can also have remote desktop access to files and folders on the account where the bot is installed ... pull and push files between their mobile device and computer. Make it like a proper file explorer and add a new settings menu tab called remote settings." Built it off by default and scoped to the member's own bot. New Remote files card in the OG Signals Settings menu (RemoteFilesPanel, its own jump-bar section): a switch to turn it on, then a small file explorer — breadcrumbs, folders first, new folder, rename, delete, upload from the phone, download to the phone. The dashboard's commands ride the member's own copy feed (copy-feed.ts adds an `rfs` array when the member switched it on, keyed by their key id, delivered once) and the bot posts results back to the new /api/public/copier-rfs (same x-copy-token). File bytes never touch the database or the feed: they move through short-lived signed links to the hub's private `copier-transit` bucket (10-minute expiry, 50 MB cap). The pure path jail (remote-fs.ts safeRel/safeName/parseCommand/parseResult, tested) keeps every path inside one base folder (config.ini `rfs_base`, default the member's home folder); og_copier.py re-checks the resolved real path is still inside that base and never runs anything it receives — list/get/put/mkdir/delete/rename only. The Boss's own bot uses the master id. Server pieces: remote-fs.server.ts (on/off, queue, results, transit signed links; hubConfig now exported from ai-keys.server), remote-fs.functions.ts (dashboard server fns). Files: remote-fs.ts/.server.ts/.functions.ts/.test.ts, RemoteFilesPanel.tsx, copier-rfs route, copy-feed.ts, settings.tsx, og_copier.py, config.example.ini.
### 2026-12-06: Purge card names both balances; MetaApi link was frozen since Friday (#509)
The Boss's screenshots before a purge: the card said "Now: $1,338.51", the group said "Balance: $528.62", MT5 on the phone said 1,058.66. Found: (1) MetaApi (account 36199162, VantageMarkets-Live 4, london) said CONNECTED but its terminal copy was frozen at Friday 4 Dec ~21:00 UTC: balance 528.62, the 4 Dec XAUUSD/BTCUSD positions, 3 orders already gone. Orders still went through (tickets 4120xxxx today), but the next minute the bot saw them missing from the frozen positions and marked them closed at $0. Fixed live by restarting the MetaApi link (provisioning redeploy, nothing at the broker touched); it reconnected and re-downloaded the history. Not the weekend: a closed market freezes prices, not the balance. (2) The purge card's "Now" was the practice tally (signals.paper), not the account. It now shows "💰 Account balance" (the broker's, which the Purge to balance button uses) and "🧪 Practice tally" separately (resetPanel, test in purge-bot.test.ts). Still to do: a watchdog that spots a frozen MetaApi copy (orders filled but never seen in positions) and restarts the link.

### 2026-12-06: Members → Bots tab for the Boss, with date expiry editing (#508)
The Boss: "add a new tab in members section showing user accounts with connected bot and ability to mod expiry dates same as VIP pro subscription and vault pass." The Members area now has two tabs (MembersTabs: People / Bots). Bots (/admin/users/bots, BotMembersPanel) lists the accounts whose OG SIGNAL BOT has checked in: connected or not, days left and exact expiry, MT5 account and balance. "Edit expiry" opens SignalExpiryDialog — the same lifetime / length / custom-date choices as VipExpiryDialog — which calls the new signalKeyAction "setexpiry" (bossKeyAction → setKeyExpiry in copier-keys.ts: sets an exact date, clamped to the 10-year cap and at least a minute ahead, and switches the key back on). Plus the quick +30 days and switch on/off. The existing Signals Control Room token panel is unchanged.

### 2026-12-06: Copy bot code from the website, typed into the bot; settings menu tidied (#506)
The Boss: "the first thing asked when they start the batch file is the copy bot code from the website, displayed in the header inside signals app and inside store inside the signal card and inside menu. Tidy up menu so all items can be seen." New connect-code flow (the reverse of the dashboard link, which still works): a signed-in member has a short code (ConnectCode.tsx, getMyConnectCode / refreshMyConnectCode, server-only rows copier.connect.<sha(code)> → account and copier.mycode.<userId> for display, 2-hour single-use), shown as a chip in the OG Signals header, a card in the Store (under the OG SIGNAL BOT card) and a card at the top of the Settings menu in OG Signals mode. og_copier.py asks for the code on first run (connect_with_code) and redeems it at /api/public/copier-connect for its token; pressing Enter with no code falls back to the old open-the-dashboard flow, and a bot with no console skips to that too. The Settings section jump-bar now wraps (flex-wrap) so every item shows instead of scrolling off. The member's key still decides access, expiry and the one-PC-one-account lock, so a code only ever connects that member's own bot.
### 2026-12-06: Backup nightly only, no live copy (#505)
The Boss: "Dont waste cloudflare and lovable at same time... do one or the other"; asked which to keep, he chose the Cloudflare nightly copy only. The nightly R2 copy reads the hub's og_bot_backup, so the hub copy now fills once a night (02:00-02:59 UTC, every minute of that hour until caught up) instead of all day; the 03:17 UTC R2 run follows. Lovable no longer sends data out for a backup during the day. Check after 03:17 UTC: hub og_bot_backup._status rows updated tonight and `_r2` last_error null.

### 2026-12-06: The OG SIGNAL BOT sets itself up: MetaTrader 5, Algo Trading, desktop shortcut, its own starter (#503)
The Boss: "do it so users dont need any input, not even a click; everything updates on its own", plus install Vantage's MT5 and a desktop shortcut to signals.ogbot.co.uk. In og_copier.py (so every self-updating bot gets it without a download): before connecting, `prepare_mt5` (Windows, run as the program) puts an "OG Signals" shortcut on the desktop once, installs MetaTrader 5 from Vantage's download (the link without its tracking part, checked to be a Windows program, run with /auto, at most once an hour) when no terminal64.exe is found in Program Files (Vantage's first), and opens MT5 with a start-up config that switches Algo Trading on (og_mt5.ini, [Experts] Enabled=1). If MT5 is open with Algo Trading off, it restarts MT5 that way, at most once an hour. The update check now also runs before connecting (at most every 10 minutes), so a fix reaches a PC whose MT5 isn't ready, and it covers the starter: a new `START OG SIGNAL BOT.bat` is left as `.bat.new` and the starter swaps it in on its next loop (one parenthesised line, read before the swap; only offered to starters that have that line). What still needs the member, once: MT5's own login (their broker password, never ours) and pressing Connect on the dashboard (it ties the PC to their account). Not tested on a real Windows PC from here: Vantage's installer's silent flag and the Algo Trading start-up config are MetaTrader's documented options; if either doesn't take, the bot says so in its window as before.

### 2026-12-06: Fewer killed cron runs: heavy jobs take turns, lighter backup and scan (#502)
The Boss: "fix the 502 errors and the CPU limit on the scan". In 6 hours of the cron log: 38 502s and 7 Cloudflare 1102s; the 5-minute jobs were fine, the trade watcher lost ~6% of runs and the scan ~12%. Both route handlers catch their own errors (they answer 500), so the 502s are the host killing the call. Changes (see AGENTS.md): the watcher's heavy studies take turns (cron-turns.ts), the backup every 5 minutes with its full sweep every 30, the scan one main pass per call and HFT's extra round once. Check net._http_response a few hours after the publish: 502/503 should be near zero, and Lovable's egress should drop. Tests: cron-turns.test.ts.

### 2026-12-06: The OG SIGNAL BOT updates itself (#500)
The Boss: "make users download the zip but all future updates done via the script automatically so users only worry about keeping the token active". og_copier.py now checks `/api/public/copier-files/version.json` (sha256 of the current og_copier.py and requirements.txt, so nothing to bump by hand) a minute after it starts and every 30 minutes. When the site's file differs, it downloads it, checks the hash and that it compiles, installs new packages first if requirements changed, keeps the old file as og_copier.py.bak, saves its trade memory and exits with code 3; the starter (`START OG SIGNAL BOT.bat`, and start_copier.bat) starts the new version straight away (older starters restart it after 15 s). Open trades stay open and are picked up again from copier_state.json. Off with `auto_update = false` in config.ini; never inside the stick's app or a built .exe. The bot reports `x-copy-updates`; members still on a bot from before this get "Your bot is an older version that can't update itself" with a one-more-download fix on the Bot page and their pinned Telegram card. This is the last download anyone needs.

### 2026-12-06: MetaApi candle reads rationed, so balance and trade checks get through (#498)
Behind the 528 balance: the hub's MetaApi function logged thousands of candle refusals an hour ("too many concurrent historical requests"), mostly the signals scan reading forex, indices, gold crosses, oil and gas while those markets were shut for the weekend. The balance read and the trade follow-up queued behind them and timed out. Fixed in two places. The hub function `ogstreamz-metaapi` (deployed, version 20, live straight away) keeps each candle answer for a while by timeframe, shares identical reads, runs at most two at once and rests a minute after a 429, answering from a slightly old copy or a local 429 meanwhile; account calls are untouched. On the site, `brokerCandles` skips non-crypto symbols from Friday 22:00 to Sunday 22:00 UTC (`brokerMarketShut`, tested) and stops asking for a minute after a 429, so the candle chain falls through to its next source. Still to check: the MT5 trade records that drifted (XAU/BTC rows still open, XAUJPY recorded closed) once MetaApi answers normally.

### 2026-12-06: Site audit: database traffic cut, song retry job on the live site, welcome title (#496)

The Boss asked for a full site audit with fixes along the way, and shared Lovable's bill (14 days: 64.9 credits; 22.1 egress for 49 GB, 24.7 database compute, 11.7 build). Audit: every public page and the signed-in pages (logged out) on ogbot.co.uk and signals.ogbot.co.uk, desktop and phone: no script errors, no sideways scrolling, signed-in pages send visitors to /welcome, unknown pages 404; all 22 public API routes refuse cleanly without credentials; every public table has row-level security and no open write policies; lint finds only formatting and intentional shorthand. Fixed: (1) the 220 KB spread model read and rewritten every minute (the biggest share of the egress): a 3 KB now copy (see AGENTS.md); (2) the song retry cron called the dev preview, now the live site; (3) /welcome said "0G B0T". Still to watch: the cron log had 33 "Internal server error" (502) answers in 6 hours, at 5-minute marks (the song retry or sports reminder jobs), and 7 Cloudflare 1102 (out of CPU) on the signal scan; recheck net._http_response after this deploy. The sandbox can't sign in, so pages behind sign-in were only checked for the redirect.
### 2026-12-06: The signals group never shows the practice balance as the account balance (#495)
The Boss: the Telegram results post said "💰 Balance: $528" while his Vantage account showed 1,058.66. 528 was the practice account (signals.paper, start 1,346 on 2026-12-04, minus its closed demo trades): `refreshScore` fell back to it whenever MetaApi didn't answer within 8 seconds. Now `accountBalanceLine` (mt5-autotrade.server.ts) decides: with an account linked, the line is the live MetaApi balance (saved as site_content `mt5.balance.last`), else that last balance from the past day with its UK time ("(at 08:12)"), else no balance line. The practice balance only shows when no account is linked (or the copy switch is off, as before). Worth checking next: the database's MT5 trades drifted from the account since 2026-12-04 (two XAU/BTC rows still "open" that MT5 doesn't have, an open XAUJPY recorded as closed), which also points at MetaApi answering slowly or not at all.

### 2026-12-06: Members' pinned bot status keeps the balance fresh (#492)
The Boss: "Balance isnt updating". The member's bot was reporting fine (ogbot004: 102.21 at 04:35, 104.78 at 08:48), but the pinned status in the Copy Trader B0T was only edited when the connection or settings changed. `statusSignature` now has two parts: before "#" what's checked at every check-in (`statusCore`), after it the balance to the dollar and a 5-minute clock while the bot runs, which the minute sweep (`sweepCopierStatus`) checks. So the balance and the "Updated" time stay fresh, with at most one edit a minute. Bots that were already running before #488 never got a card (it was only made when a bot came online): the sweep now posts and pins one, once (`statusOffered`), for any running bot whose member has Telegram linked.

### 2026-12-06: Windows bot hold time, ⚡ Generate on the Boss's bar only (#491)
The Boss: "do as much as you can without my input", from the MT5 handover. (1) The Windows bot (og_copier.py, also og_stick.py) now closes a trade at market once it has been open longer than the card's hold time (copy settings holdMin, read from the feed's settings; hold_expired; trades opened before this version have no openedAt and are left to the signal). (2) OG B0T's bottom bar: the ⚡ Generate Signal Now button shows only in the Boss's chat (mainKeys: Boss = ⚡ + Menu + Clear chat; members = Menu + Clear chat; not linked yet = Clear chat + OGBOT.CO.UK). Typing the button's text or "signal" still gets anyone a signal, and the signals group's own button is unchanged. Flow tests updated. Checked: migration 20261130010000 is applied. Not done: 30-minute charts (see the handover note). Checks: typecheck, the full suite, the build.

### 2026-12-06: The signals app as a simple remote for the bot (#489)
The Boss: "Improve the signals app so its simple and straightforward and easy remote to the bot". New `BotRemote` (`src/components/signals-app/BotRemote.tsx`): one card with the copy switch (PowerOrb), 🟢 Connected / 🔴 Not connected with last check-in, MT5 account, balance, days left, what to fix (with Renew), the member's settings folded under ⚙️ Settings (`BotSettingsChoices`), and links to the Bot page and their Telegram status. It sits at the top of /signals (compact: first problem only) and replaces the status panel, BotHealth and the separate settings panel on /copier. The Boss without a key gets a Control Room button. /signals' control strip lost its duplicate "Your bot" tile and the "All / Live only" filter (live setups already come first). The app's tabs are now Signals · Bot · Results · Store · Account: the cloud copier (/copy) is linked from the Bot page instead of having its own tab.

### 2026-12-06: Members copy every account trade; pinned bot status and own settings in the Copy Trader B0T (#488)
The Boss: the ogbot004 member's bot "has not had a single trade since it was connected". Cause: the copy feed only carried group-card signals from trade_signals, and since entries went silent and waiting trades became limit orders most account trades never get a card, so members' feeds were empty while the Boss's account traded. Fix: the feed now adds every filled trade on the Boss's account (`mt5_trades`, open or closed, last 24h) as a member feed entry (`accountTradeSignals` in `copy-feed.ts`; a setup already in the feed as a signal is skipped, tested). Members' bots from 2026-12-05 on (they send `x-copy-logged-in`) get every market the feed carries; older downloads keep gold and bitcoin. `og_copier.py` sizes the 2% risk cap on any symbol through MT5 (`order_calc_profit`). That member had two keys on one account and the site/Telegram could pick the unused one: `pickUserKey` now picks the one the bot checks in with (also on sign-in). Their bot is an old download (no health headers): they should download it again from the Bot page.
Copy Trader B0T for members: their card is a status that is pinned and edits itself (🟢 CONNECTED / 🔴 NOT CONNECTED with last check-in, MT5 account, balance, days left, copy on/off, settings, what to fix; `myPanel`, `statusSignature`), a "✅ Your OG SIGNAL BOT is connected" message when the bot comes online (a pinned card is made if they had none), and a "stopped checking in" message from the minute sweep (`sweepCopierStatus` in trade-signal-watch). ⚙️ Settings: lot size (Auto/Small/Medium/Large), pairs (every market / gold and bitcoin), most trades open (3/6/10/bot's), saved on the key as `lotSize`, `pairs`, `maxOpen` (new names: the old `lotBand`/`markets` stay ignored) and applied by `memberSettings`; still capped at 2% risk. The same settings on the Bot page (`MyBotSettingsPanel`, `setMyCopierSetting`). PC-bot members see their status for 📈 Copy trading and anything they type.

### 2026-12-06: Unlink Telegram, Copy Trader bot options, and a control-room /signals (#487)
The Boss's asks. Unlink Telegram: "🔓 Unlink Telegram" in the OG B0T menu (confirm, then the link on the profile is cleared), the same in the Copy Trader B0T, and an Unlink button on the website (Settings card and the Bot page's Telegram panel); linking another account works as before. Copy Trader B0T members' keyboard now has 🌐 Site version (opens signals.ogbot.co.uk), 📊 Results, 🔔 App alerts and 🔓 Unlink Telegram (members get the new buttons after /start). /signals: the two big cards that repeated the Copy and Bot tabs are gone; a control-room strip sits under the hero (live setups, next-signal countdown, your bot's state and days, the streak linking to Results) and the hero says "Live · Control room".

### 2026-12-06: App notifications without Telegram (#486)
To-do item 3 of the OG Signals list. The Bot page (/copier) has an "App notifications" panel: Turn on asks the phone or browser, then five switches (new signal, take profit hit, stop hit, my trades closed with the result, days running out). Sent through the new hub Edge Function `ogstreamz-push` (source in `supabase/hub/functions/ogstreamz-push`, deployed on the hub, JWT checks off, hub key required), which makes each app's VAPID keys itself on first use and keeps keys and devices in the hub's new `ogstreamz_push` schema (server only). Nothing for the Boss or Lovable to enter. Not yet checked end to end: the first "Turn on" on the live site after publishing makes the keys; check a test notification then.

### 2026-12-05: OG Signals small touches: next-signal countdown, market filter, share cards, Renew button (#485)
To-do item 5 of the OG Signals list. /signals shows a ticking "⏳ Next signal likely in 12:30" pill (the signals bot's own estimate from when it really posted over the last week, any market; "any minute now" once the middle of the estimate passes) and a market filter (All markets / Gold / Bitcoin, remembered on the browser). /results has a "Latest wins" list with a Share button on each, and on the member's own winning closes: it draws a picture card in ogbot.co.uk's colours and opens the phone's share sheet, or saves the picture where sharing isn't supported. The Bot page's "days running out" and "days have run out" warnings have a Renew button that starts the pass checkout (or the free claim).

### 2026-12-05: Results page on OG Signals (#484)
To-do item 4 of the OG Signals list. New page /results (website only, in the OG Signals pages list; the win-rate block on /signals links to it). It shows the signal record since the Boss's last reset: signals, won, lost, net pips after the spread (Vantage's recorded typical spread for that hour is taken off each settled signal), a running pips line, the streak, and every market with its best and worst. Beside it, the member's own copied trades in dollars, straight from MT5 (profit + swap + commission, so the spread is in them): trades, win rate, profit, best market, a running profit line, per-market totals and the latest closes. The Windows bot now reports its last closed trades about once a minute (x-copy-closed), kept on the member's key; the Boss's own figures come from his MetaApi account (mt5_trades). Members need the new download for their own trades to show. Details in AGENTS.md.

### 2026-12-05: Live bot health on the Bot page (#483)
To-do item 2 of the OG Signals list. The Windows bot now tells the site, on every check-in, whether MT5 is logged in, whether Algo Trading is on, and its latest error; the site keeps them on the member's key and /copier shows "Running on your PC · MT5 <account> · last check-in 5s ago" with each problem and its fix (Algo Trading off, MT5 not logged in, not checking in, never connected, days running out, access off, copy off, the bot's own error). Details in AGENTS.md. Also ticked off to-do items done by #481/#482 (broker SL and TP on the Windows bot, limits on both sides, more crypto). Members need the new download for the health part; the page's other problems work for everyone.

### 2026-12-05: More crypto, limit orders on both sides, and broker stops with a profit lock on the Windows bot (#482)
The Boss asked for three things. (1) Crypto Vantage offers that the engine reads: SOL, XRP, BNB, ADA, DOT, LTC, TRX added with Vantage's contract sizes (checked through a temporary read-only hub function, now retired: `tmp-crypto-spec-check` returns 410); crypto trades day and night; win sizes fixed for the new coins. (2) Buy and sell limits on both sides of a market: per-side slots in the limit book, the cross guard allows a waiting order the other way, and in HFT each waiting order gets its mirror on the other side (`mirrorLimit`). (3) Windows bot: SL and TP at the broker on every trade, and above $10 profit the stop locks half the best profit and trails. Tests added. Note for the other Claude: this session no longer has the hub's management token, so hub function calls go through a deployed function.

### 2026-12-05: Weekend trading: ETHUSD added; stuck BTC limits handed back (#481)
No trades since 04:44 UTC: forex is shut at the weekend and the best setup, ETHUSD at 78%, was refused with "skipped: market" because ETHUSD wasn't on the auto-trader's list (BROKER_SYMBOLS). Added (the contract-size check still guards it). The orphaned BTC sell limit still waiting was marked pending again so #480's trim manages it. New standing rules in CLAUDE.md: clear pending orders any time without asking; never stop trading at the weekend.

### 2026-12-05: No more piles of limit orders in one place (#480)
The Boss's screenshot showed about 80 BTC sell limits a few points apart. Cause: the follower marked a waiting order cancelled as soon as it was missing from MetaApi's order list, so the bot forgot it and placed another every two minutes (187 in a day). Now a missing order stays waiting until it expires, and every pass keeps at most two waiting orders per market and side, cancelling the rest at Vantage. The 69 still waiting were put back under the bot's control after publishing so the clean-up cancels the extras. Both-sides limits are on the to-do list.

### 2026-12-05: OG Signals guided start, a simple control room, and ogbot.co.uk's theme everywhere (#479)
The Boss asked for the signals app ideas on the to-do list (they're under To-do list), then the guided start and a control room with simple buttons, range pickers and on/off switches, all in ogbot.co.uk's theme, a rule for every future sub app and module (now in CLAUDE.md). /signals now has a Get started card (claim, download, connect, running, Telegram) that ticks itself off and hides once done. The control room (/admin/signals) opens on Quick controls: the big switches and range pickers from the Copy page; the old switchboard is below it. The shared signals look now uses ogbot.co.uk's blue edge, glass cards and silver accent; green only means good.

### 2026-12-05: Claim the OG SIGNAL BOT from the store on both sites; a clearer README (#478)
The Boss asked whether the README gives clear instructions and for members to claim the bot from the store on ogbot.co.uk or signals.ogbot.co.uk. The zip's README is now a full step-by-step guide with fixes for common problems. signals.ogbot.co.uk has a Store tab showing only the OG SIGNAL BOT (claim free / buy days, the same card and checkout as the main store); ogbot.co.uk/store already had it. After claiming, both point to the Bot page to download and connect. Found, not changed: the Windows bot doesn't put the take profit (and only sometimes the stop) at the broker, unlike the website's MT5 trades; waiting on the Boss.

### 2026-12-04: OG SIGNAL BOT in one universal zip; it connects itself from the dashboard (#477)
The Boss asked for one zip that's the same for everyone and a bot that asks the member's dashboard for access instead of a token. Now /copier has one download (OG-SIGNAL-BOT.zip). On first start the bot shows a code and opens the member's OG Signals dashboard; they check the PC name and MT5 account and press Connect, the bot collects its access by itself, saves it in link.json and binds to that PC and MT5 account on its first check-in. If that access stops working, it shows a new code. The zip has an "Open OG Signals" shortcut (signals.ogbot.co.uk once that address is set up in Lovable Domains, the main site until then). The Bot page also has a Telegram panel: link Telegram to OG B0T, copy on/off, and the Copy Trader B0T. No migration (pending links live in site_content).

### 2026-12-04: OG Signals app redesigned, with the Boss's copy bot controls (#476)
The Boss asked for the signals app rebuilt as the best interface, from the copy bot controls to the graphics. All three pages (Signals, Copy, Bot) now share one look (`src/components/signals-app/`): a hero over a code-drawn live chart, a win-rate ring, a stop-to-target ladder on every signal card with the live price moving along it, big power buttons for copy on/off, and tap-sized tiles. On the Copy page the Boss gets every Copy Trader B0T switch, saved through the same code as Telegram and the control room. Members' pages keep the same features in the new look. Also fixed the control room's max-trades buttons, which the server was refusing.

### 2026-12-04: Learning from the Boss's trades: no too-tight stops, lots follow real results (#475)
The Boss asked the bot to learn from his data. His Vantage record (Dec 1-4) showed two leaks. First, signals with a stop closer than the bot's minimum (5 spreads on gold) were widened at the broker and mostly lost: gold 28% won, -$283. Those are now kept as practice (shadow) trades instead of going out. Second, confidence didn't predict wins (85-89% won 45% and lost the most), yet the lot range gave them the biggest lots. On the Boss's account the lot inside the range now follows that market and side's last 30 real trades: losing money = the smallest lot, winning 70%+ = the top. `src/lib/trade-learning.ts`.

### 2026-12-04: Nightly R2 backup is on (#474)
The Boss saved his Cloudflare key in the hub as `CLOUDFLARE_API_TOKEN`. A test run of `og-bot-backup-r2` wrote all 67 tables copied so far to the R2 bucket `og-bot-backups` (`og-bot/2026-12-04/`), and `_status` row `_r2` reads ok. From now on it runs every night at 03:17 UTC. Docs only.

### 2026-12-04: Live backup keeps its place (#473)
The first live runs copied rows but the watcher's deadline cut them off before they saved their place, so they kept recopying the same tables. `backupToHub` now saves its place after every page, checks for changes in every table (empty checks no longer count towards the 12-page limit), starts each run where the last stopped (`state.next`), and skips the sweep when time is short.

### 2026-12-04: Backup A + C: live copy in the hub, nightly copy in Cloudflare (#471)
The Boss chose backup options A and C. **A:** every OG B0T table is copied each minute into the hub's new `og_bot_backup` schema (`src/lib/hub-backup.server.ts`, run by the minute watcher). The copies are plain tables with no triggers or foreign keys, so nothing fires there, and nothing is ever deleted. The hub's `og_bot.mt5_trades` also got the two columns it was missing. **C:** the hub function `og-bot-backup-r2` writes the whole copy to the Cloudflare R2 bucket `og-bot-backups` every night at 03:17 UTC, gzipped and kept forever. It waits on the Boss adding the hub secret `CLOUDFLARE_R2_TOKEN`. Notes: `SUB-APPS/hub/backup.md`. Not built yet: switching the site over to the copy if the main database goes down (it goes with leaving Lovable).

### 2026-12-04: Bitcoin hedges may go against the trend (#470)
The Boss: "btc yes hedge". `blockedByTrend` (entry-quality.ts) lets a hedge through, so an open BTC trade gets its opposite hedge even against the 1-hour trend. Ordinary BTC signals still trade with the trend only. Also from the Boss: Meta trade SL stays at the wicks (it already trails a spread past the last closed 1m candle's wick), and the old gold buy limit at 3746.90 stays.

### 2026-12-04: OG Signals app on signals.ogbot.co.uk (#469)
The Boss asked for his signals app cloned into its own app like the track app, with every change coming from the main project, and members moving to their own database as they sign in. Built as the second sub app, OG Signals (`OG_SIGNALS` in `src/sub-apps/registry.ts`): the signals, Copy Trader, OG SIGNAL BOT and store pages with their own start page, tabs (Signals, Copy, Bot, Account), emerald look and an installable web app (`public/manifests/og-signals.webmanifest`). There are no store apps (his choice; trading stays off the stores). Each sign-in and each new account there is also sent to the hub's auth bridge (`src/sub-apps/hub-move.ts`), which makes the same account in the hub's database the first time. Sub app tabs, landing words and wallpaper now come from the registry, so Roast Tracks looks the same as before. The Boss still has to add signals.ogbot.co.uk on Lovable (no primary domain). Until then: https://ogbot.co.uk/welcome?subapp=og-signals. Phase 2 is in the handover.

### 2026-12-04: The Boss without limits, free checkouts for him, member key limits kept (#468)
The Boss: unlimited everything for him, buy everything free to see the flow, members keep expiry and one bot per key at the current free price (ask him again when the price is revisited). bossFreeCheckout adds a 100%-off coupon to his website checkouts; his ready zip always uses the master token. New CLAUDE.md house rules record both.

### 2026-12-04: OG SIGNAL BOT ready zip with a one-click starter (#467)
The Boss: update his downloadable zip and make a script needing nothing but start/stop in the Telegram copy bot. /copier now downloads OG-SIGNAL-BOT.zip built in the browser with the token inside (zip-store.ts) and START OG SIGNAL BOT.bat (copier-starter.ts): installs Python if missing, the packages, starts with Windows, restarts the copier if it stops. The Boss gets his own feed token in it. The Control Room's exe download link (copier.downloadUrl) is still unset.

### 2026-12-04: 🛡 Meta trade SL (#466)
The Boss: leave his manual MetaTrader trades alone, only trail a visible stop he can still move, on its own switch. The close-and-reopen on signals is off (MANUAL_REVIEW_ON false); the trail has the copy-card switch 🛡 Meta trade SL (copy.settings metaTradeSl, on by default) and trails a spread past the last closed 1-minute candle once the trade breaks his way (candleTrailStop), forwards only, never closing.

### 2026-12-03: Banked manual trades wait for a pullback (#465)
The Boss: the bot closed his manual BTC trade and reopened it at the same price. reviewManualOnSignal now reopens with a limit order half the banked gain back (manualPullback, at least 2 spreads), expiring in 2 hours.

### 2026-12-03: Hedge every open trade, any pair (#464)
The Boss: "if there is open trade in any pair, look for hedge trades in opposite direction". The hedge step now reads the Boss's open MT5 trades on every pair (mt5HedgeRows), hedges trade on his account at the hedge floor (55%), and the cross guard allows the opposite side on the same pair for a hedge. Bitcoin's with-trend rule (#462) still drops a bitcoin hedge against its 1H trend.

### 2026-12-03: Gold max lot 0.08 (#463)
The Boss: "make gold max at 0.08 from now". risk-sizing.ts GOLD_MAX_LOT 0.2 → 0.08 (cappedLot in placeAutoTrade, after the lot band and the wider-stop cut).

### 2026-12-03: Bitcoin trades with its 1-hour trend only (#462)
The Boss OK'd: no bitcoin sells while the 1H chart rises, no buys while it falls (entry-quality.ts blockedByTrend, in waitForBetterPrice), and the learned "no room" switch-off can't apply to bitcoin (NEVER_RELAXED). Fewer bitcoin trades on one-way days, on purpose.

### 2026-12-03: No more stacked orders stopping out together (#461)
Two clusters of about ten gold buy limits filled and stopped out together. Now: after 3 losses in a row a market and side places nothing for 30 minutes (was: waits deeper); same-side limit orders a whole stop apart and at most 2 waiting per market and side; gold stops at least 5 spreads with band lots cut so the dollar risk stays the same. flood-rules.ts, risk-sizing.ts, signal-broadcast.server.ts, mt5-autotrade.server.ts. The gold buy limits already waiting at Vantage were left for the Boss to decide.

### 2026-12-03: Closed trades leave the group (#460)
The Boss: don't keep closed trades displayed in the group. The copy bot's "I have placed…" message is deleted when the trade closes, no close message is posted, the score post is refreshed. The 326 older ones are cleared 25 every 2 minutes; their pointer rows go too (less database). The old separate "CLOSED IN PROFIT" messages had no stored id, so they can't be deleted by the bot.

### 2026-12-03: Win rate: enter at the plan, trend side, losing streak (#459)
The Boss asked for all three fixes without fewer trades. Waiting entries go in at market only within a quarter stop of the plan (was a whole stop at 85%+); against both the 1H and 15M trends, or after 3 losses in a row on a market and side (30 min), the trade waits as a limit half a stop further on. entry-quality.ts, signal-broadcast.server.ts waitForBetterPrice, signal-entry.ts. Today's replay: the streak rule touched 7 trades (-$2.70 net); the trend rule can't be replayed exactly (trends weren't stored). Watch the fill rate of the deeper limits.

### 2026-12-03: Aim low chases: TP runs away, stop follows closely (#458)
The Boss: winners hit TP instead of the trailing stop. Aim low was on ($10 target, since 13:51) and the TP sat $3 ahead of the profit, hit between the 20-second passes; the bank sweep also closed trades at $5 (0.05 lot). Now from half the target the stop trails (gap 40% of the target, closing to 20% at the target) and the TP runs a whole target ahead; tpForTarget and the bank sweep leave trades whose stop locks profit alone. dollar-ladder.ts, mt5-autotrade.server.ts, the copy card's Aim low line.

### 2026-12-03: roasttracks.ogbot.co.uk live (#457)
The Boss connected roasttracks.ogbot.co.uk to the Lovable project and unset the primary domain (with a primary, Lovable 301'd it to ogbot.co.uk and Roast Tracks mode was lost). Checked: it serves 200, opens as OG B0T Roast Tracks, other pages bounce to its start page, and the 5-step wizard works. Never set a primary domain on the project again. Google sign-in on the new address still to be tried.

### 2026-12-03: Track app home theme and 5-step wizard (#456)
The Boss: OG B0T's home theme and logo in the track app, blended into the wallpaper; one screen per wizard step, overlapping toggles moved to the next page; clear navigation. src/sub-apps/SubAppTheme.tsx (wallpaper with music/cuss battle/coins art, masked master logo, mascot header). CreateNowWizard steps come from section lists: MAIN_STEPS (3, unchanged) and SUB_APP_STEPS (5). Next for the track app: move title ideas, "improve my story", the queue runner and prepay into a hub Edge Function; payments last (SUB-APPS/roast-tracks/README.md, "What runs where").

### 2026-12-03: Reward never smaller than risk (#455)
The Boss: "I've lost a lot of money on these bad trades". 3 Dec: gold buys 55 trades, 24 won, -$291.70 (wins ~$12 at TP 2.46, losses $20-50 on 4-9 point stops), BTC sells +$87.88. Caused by #450: lots went 0.01-0.02 → 0.05 while the dollar take profit and the $1 bank sweep stayed fixed. Take profit now at least the stop distance (tpAtLeastStop); the bank sweep needs $1 per 0.01 lot.

### 2026-12-03: Sub app addresses without CoDUB (#454)
The Boss: no need to rely on CoDUB for roasttracks.ogbot.co.uk; he'll copy this modular sub app system onto CoDUB later, so CoDUB's developers can make new apps that join squishi.city and get their own store builds. The CoDUB-repo fallback is no longer needed. SUB-APPS/roast-tracks/README.md has the DNS-only route (Lovable domain + grey-cloud A record to 185.158.133.1), which needs the Boss in Lovable and Cloudflare. Docs only.

### 2026-12-03: Less database load (#453)
The Boss: "reduce the database usage by whatever you think won't harm the frequency of trades". New migration 20261203100000_less_database_load (site_content out of Realtime, an index for the alert bar's shadow read); shadows save their candle mark alone every 10 minutes; the spread model is rounded to six significant figures; alertBar cached 30 minutes. Trade placing, sizing and gating untouched.

### 2026-12-03: Commodities first, by rebate (#452)
The Boss sent his Vantage IB rebate screen (forex 3.55 GBP on 0.79 lots, commodities 13.20 on 1.04, crypto 2.77 on 4.27): "adjust the priority accordingly, keep BTC and gold rules the same". Half of each pass's extra reads now go to the commodities (signal-markets COMMODITY_MARKETS, priorityRotating); the card's rebate uses the new per-lot rates (trade-strategy rebateGbpPerLot). Gold and bitcoin untouched.

### 2026-12-03: Medium lot band is 0.05-0.15 (#451)
The Boss: "change the mid range so its 0.05-0.15". LOT_BANDS.medium (copy-feed), the members' copier label (copier-keys), og_copier.py and the Aim low target factor (dollar-ladder BAND_MIDDLE medium 0.1: small to medium now moves $5 to $11). Tests updated.

### 2026-12-03: HFT keeps to the card's lot range (#450)
The Boss: "let HFT respect the lot size selection range". The Boss's own trades (placeAutoTrade) now keep the risk-sized lot inside the picked band (copy-feed lotInBand). The band is Large (0.1-0.5), so HFT trades go from 0.01-0.02 to at least 0.1; gold still caps at 0.2. Also pinned the clock in an mt5-autotrade test that failed outside London hours.

### 2026-12-02: Only add to winners (#449)
The Boss: "check the win loss rate, been losing so much, tweak according to u". Last 3 days: BTC sells +$35 (59W/30L), gold buys -$57 (5W/14L), and the losses came in clusters: nine gold buys filled one after another as price fell and stopped out together (-$45, 20:34-21:20 UTC), and bitcoin sells were added at worse prices (-$25, 18:40-19:10). flood-rules stackBlock, checked in placeAutoTrade: a new trade on a market and side must be a spread better than every open one there, and limit orders keep a quarter of the stop apart. No cap on how many.

### 2026-12-02: No 2-per-market cap on bitcoin and gold (#448)
The Boss: "remove limit of 2 for BTC and gold". Limit orders (limitOrdersPerPair, UNCAPPED_MARKETS), open trades with HFT on (floodMarketRoom) and reversals (reversalRoom) no longer cap BTCUSD and XAUUSD. Other pairs keep 2.

### 2026-12-02: HFT learning pause switched off (#447)
The Boss agreed to switch it off: after #446 the "HFT has learned this setup loses money" pause refused 6-9 setups a scan. placeAutoTrade no longer checks it (hftLearnedBlock removed).

### 2026-12-02: Risk budget never refuses a trade; scan log counts the reasons (#446)
After #445 the scan log showed most setups refused with "the account's risk budget is used up" (a 0.05-lot silver limit order from the Aim-low band held ~$100 of ~$115). The Boss said no limits: a used-up budget now places the trade at 0.01 lot (the band still applies). Scan runs keep `reasons` (the account's answers, counted).

### 2026-12-02: Limit orders for every good waiting setup; 85%+ enter at market (#445)
The Boss: place the actual trades as limit orders and instant execution for good trades, not just announcements. Waiting setups now become limit orders with HFT on or off (the scan log's waiting_entry note says what the account did); 85%+ setups enter at market within a whole stop distance. Today's dry spell was the daily brake refusing every order (removed in #444).

### 2026-12-02: Daily brake removed completely (#444)
The Boss: "remove the brake completely, no limits". placeAutoTrade no longer stops after a 3% losing day; the 🛑 Daily brake button (#439), the dailyBrake setting, dailyBrakeHit/DAILY_BRAKE and their tests are gone. The risk budget, max open and per-pair limit orders are unchanged.

### 2026-12-02: Gold capped at 0.2 lot; card tally from the account; daily brake shown (#443)
The Boss: gold max 0.2 lot; the copy card (82% win rate) didn't match MetaTrader (mostly losses); trades had dried up. Gold orders are capped at 0.2 lot (cappedLot). The card's 🏆 line counts the account's own closed trades this month (accountTally), not the signals group's record. The dry spell was the daily brake (today −$66 on $1,156 by 07:34 UTC); the card now says when the brake has stopped new trades. The brake itself is unchanged; the Boss can turn it off with 🛑 Daily brake on the card.

### 2026-12-02: Sub app zips served from public/ (#442)
The Roast Tracks download links were 404 live after #438: the zips were written into .output/public after the build, which the hosted build doesn't serve. The sub-app-packages step now makes them before the build into public/sub-apps/<id>/repos/ (git-ignored), so Vite copies them with the other public files.

### 2026-12-02: Manual MT5 trades: each signal reviews all of them, not just its pair (#441)
The Boss: "all manual trades, not just pair". reviewManualOnSignal now closes every manual trade $1+ in profit on any pair and reopens it at market (same lot, no TP); manualReview decides the stop: the signal's pair same way takes the signal's stop, other way banked; other pairs keep their own stop while it's behind the price.

### 2026-12-02: Group shows only active trades, no "rebate mode"; the Boss's manual MT5 trades trail and are reviewed on each signal (#440)
The Boss: no "rebate mode" in the group, no entries mentioned before entering, only active trades (not limit orders); manual MetaTrader 5 trades trail once in profit (no TP changes); on each signal, close them if in profit and reopen. postOnce now places the order first and posts only an opened trade, in the done tense (limit orders and turned-down setups: scan note "not_active"); the lock line is "🔒 In profit" for every trade. manual-trades.server.ts: trailManualTrades each watch pass, reviewManualOnSignal after each posted signal (same pair, $1+ in profit: close; same direction: reopen same lot at market with the signal's stop, no TP). The Boss's first message also asked for a 0.2 lot max on gold; the re-send left it out, so it isn't built.

### 2026-12-02: Daily brake switch; setup scan every 2 minutes (#439)
The Boss: no limit orders with HFT on. Cause: the account was 5% down on the day, so the 3% daily brake paused every trade. He chose a switch: 🛑 Daily brake ✅/❌ on the copy card (on by default). Then: find setups every 2 minutes to cut database use: signal-scan cron is now */2 (migration, applied directly). The trade watch stays every minute.
### 2026-12-02: Roast Tracks: ready-to-build app zips on every publish, APP REPOS and MEDIA in OG VAULT, 4 promos (#438)
The Boss: promos (2 each, different, named by length), a MEDIA folder, and APP REPOS > WEBAPP / IOS / ANDROID to download later for the APK and IPA, "wired properly". scripts/sub-apps/pack.mjs makes self-contained Android and iOS zips, built into the site on every publish (vite.config.ts) at /sub-apps/roast-tracks/repos/; the Android zip was unzipped in a fresh folder and built. OG VAULT links point there. 4 LTX promos ($10.40) in MEDIA > Promo videos (short)/(long).

### 2026-12-02: Bank $1+ every 10 minutes (#437)
The Boss: every 10 minutes, close all trades $1 or more in profit. bankProfitsSweep closes the Boss's MT5 trades at >= $1 profit every 10 minutes; switch 💵 on the copy card, on by default. Tested.

### 2026-12-02: Purge & reset in two taps, back to the main menu (#436)
The Boss: purge has too many steps. The card now shows only Purge to balance / Purge to $500, then Confirm; when done, the card turns into the main copy card with the result on top. Tests updated.

### 2026-12-02: At least one signal an hour, and one right after the quiet-chat nudge (#435)
The Boss: in any mode at least one signal per hour; and give a signal straight after the random quiet-chat message. maybeHourlySignal posts the strongest gold/bitcoin 5m/15m trade when the group has had none for an hour, or once right after og-idle-nudge posts (signals.hourly.force). No AI desk or gate, switchboard and repeat checks still apply. Tested.

### 2026-12-02: HFT's own signals trade silently, not posted in the group (#434)
The Boss: in flood/HFT mode don't announce those signals in the group, only the other strategies; keep the balance and tally real. postOnce silentInHft: flood fill and reversals trade (Boss and members) without a group card while HFT is on. Balance and tally already come from the real account and real closed trades (#416), silent ones included.

### 2026-12-02: Bitcoin on 5 minutes, re-checked every 5 minutes (#433)
The Boss: 5-minute trades for bitcoin instead of 1-minute reversals, and when each 5 minutes is up, re-evaluate and close if the bias has changed. No 1-minute bitcoin anywhere (main scan, reversals, flood fill). Each running bitcoin trade is re-checked once per finished 5-minute candle; a bias turned against it closes it at market (a win if in profit), MT5 too even with Aim low on. rebiasDue and biasFlipped tested.

### 2026-12-02: Cross pair guards after ten losses in a row (#432)
The Boss: the last ten trades all lost. Cause: all on the new crosses, opened in Asian hours, stopped out together at the London open, the same bet several times (EUR/AUD and GBP/AUD sells), 0.1-lot trades from the Aim low band, wide exotic spreads. Fixes on the Boss's MT5 (pair-guards.ts, tested): crosses only 07:00-22:00 UK, one per pair and no same-currency bet twice, skip spreads over 15% of the stop, Aim low band lot capped at 0.05 unless the large band. Gold and bitcoin unchanged.

### 2026-12-02: One login for every app: the hub auth bridge (#430)
The Boss chose the bridge: apps on the OGSTREAMZ hub sign in through ogstreamz-auth-bridge, which brings an OG B0T account into the hub the first time its owner signs in (password checked with OG B0T, nothing copied in bulk). Deployed and checked (a made-up login gets wrong_password). Guide: SUB-APPS/hub/auth-bridge.md.

### 2026-12-02: Limit orders 2 per pair, no total cap; TPs follow the Telegram target (#429)
The Boss: 2 limit orders per pair, no total; tighten TPs to the target set in Telegram. Live trades showed TPs left at older targets (about $10, or the $2 flood TP) after the target changed. Now, with Aim low on, open trades (before trailing) and waiting orders are brought to the current target each minute (partner's ladder untouched otherwise).

### 2026-12-02: SUB APPS, and the first one: OG B0T Roast Tracks (#428)
The Boss: a SUB-APPS folder of standalone apps (store listings + a subdomain web app, easy to open in Android Studio), starting with Roast Tracks = the Music hub without Nasheed, PG that insults without swearing, 18+ unchanged, website unchanged. Built: SUB-APPS/ (README; roast-tracks with Android + iOS Capacitor projects, store listing, screenshots, guide), sub app mode in src/sub-apps (UA tag, subdomain or ?subapp= preview), the PG insult style in generate-lyrics, and OG VAULT folders OG BOT STUDIO > SUB APPS > ROAST TRACKS. Android debug and release builds checked. The web address needs codub-api's fallback (SUB-APPS/hub/codub-api-subdomains.md) in the CoDUB repo, which needs the Boss's OK. Partner's Claude: touch welcome.tsx, __root.tsx, _authenticated/route.tsx, CreateNowWizard, SongWorkspace with sub app mode in mind (only behind useSubApp()).

### 2026-12-02: Lot bands under the Aim low target; the target follows the lot by half (#427)
The Boss: move the lot size buttons right under the Aim low target; a lot change moves the target by half (lot doubles, target +50%); the target can still be changed on its own. Chose the copier bands: they now sit under the target, a band change scales the target (targetForBandChange, tested, reversible), and with Aim low on the Boss's own trades use the band's lot.

### 2026-12-02: Aim low target ➖/➕, and Trend follow on its own in the Boss report (#426)
The Boss: let me set the Aim low target lower or higher, then show Trend follow's results on their own. Copy card: 🎯 ➖ / Target $N / ➕ over $2–$50 (`aimLowUsd`); the ladder scales with the target (`ladderLevels`, tested). Boss report: new "By strategy" table with 📈 Trend follow (tight stop) on its own line (`strategyOf`, tested).

### 2026-12-02: 📈 Trend follow with a tight stop, on by default (#425)
The Boss: signals that follow the trend with a tight SL, on by default, switchable on the website. New strategy `trendTight` (engine-config, default on): the engine's 5-minute trade on gold and bitcoin, kept only when it goes with the bigger trend, stop at half its risk, one target at 1.5x; one per market, tried every 2 minutes, through postOnce. Switch on the website (Trading switches) and the Telegram strategies card. `trend-tight.ts` tested.

### 2026-12-02: 🎯 Aim low switch: $5 take profit, +$1 lock above $3, trail from $4 (#424)
The Boss asked for a master toggle in Telegram, named "aim low with a tick or a cross". On the copy card: 🎯 Aim low ✅/❌. On: the Boss's trades aim for $5; above $3 the stop locks +$1; from $4 the stop trails $1 behind (never under +$4) and the take profit moves $1.50 ahead, both at Vantage (`runDollarLadder`, `dollar-ladder.ts` tested). Signal-driven stop/TP moves and signal-ended closes step aside while it's on. Boss's account only.

### 2026-12-01: Less Lovable usage (#423)
The Boss: Lovable says OG B0T is using more credits than usual; option 1 (cut usage, no move). Found: two every-minute jobs keeping the server busy ~40s a minute, browsers re-fetching site_content on every bot write (realtime, the biggest database job), and a 125 MB cron log. Browsers now refetch site_content every 5 minutes instead of live; the watch and the scan pass every 20 seconds (were 12 and 10) and the watch stops early when nothing is live; the cron log was cleared (database 178 → 125 MB) and a nightly clean-up job keeps two days (migration `20261201170000_cron_log_cleanup.sql`, applied directly and idempotent). The full move off Lovable stays with the Boss's Claude (In progress).

### 2026-12-01: LTX promo videos for OG B0T, Why and CoDUB in OG VAULT (#422)
The Boss: promo videos for TikTok and YouTube with LTX, in OG VAULT's folders. New hub function ogstreamz-ltx (source in supabase/hub/functions/ogstreamz-ltx) works only through public.hub_ltx_jobs, uploads each finished MP4 to OG VAULT's download storage and lists it (staff only). First batch: 6 clips (9:16 and 16:9, 20 s, sound) for OG B0T, Why and CoDUB, about $15.60. New OG VAULT folders under OG B0T > MEDIA and Why > MEDIA. Details in docs/RENDERING-TODO.md.

### 2026-12-01: Longer hold trades in the mix (#421)
Long holds run in every mode (were HFT only), from the 1-hour chart first, up to 2 per market; the never-a-loss lock waits for half the stop distance on a hold. The hub already holds OG B0T (og_bot) beside Padel Rival (padel) and OG Vault (public vault_* tables).

### 2026-12-01: OG B0T savage again, the right dictionary (and its hub copy), never-a-loss lock, wick sniper (#420)
Foul Mouth is full savage from the first reply again (the 3 Nov softening is off). Every OG prompt has the house dictionary; a code dump in og_persona.script and the stale "Sonix" dictionary are never sent; the dictionary row was rewritten in both databases and the hub og_bot copy brought level. Signals: every trade locks a spread past the entry once 5 spreads in profit (before TP1), 85%+ setups get a 0.5R entry window (and re-entries), and the 1m wick sniper enters on the forming candle.

### 2026-12-01: Free PC copier beside MetaApi, limit orders by balance, Battle Zone bite back, simpler menus (#419)
The Boss: the copy card now shows both ways (☁️ cloud MetaApi, paid, PC can be off; 🖥 free OG SIGNAL BOT token on a Windows PC that must stay on) with the difference. Limit orders: 5 per pair and 5/10/20 in all by balance. Battle Zone: the logs showed every reply since 24 Nov came from the polite models; the swearing model is first again with 9s to itself. Menus: OG B0T's menu and "/" list cut down, the copy bot gives members the copy card and one button, and the Boss's card is short lines. Webhooks: all three bots OK. Still to check: the scan timeouts after #418.

### 2026-12-01: Signal scan inside 50 seconds; MetaApi's cost in the month's profit (#418)
After #417 the watcher stopped timing out (4 in 4 on time, the HFT lab reports "late"), but the signal scan still timed out 3 in 4, so the flood fill (HFT's top-up to 10 trades) was often cut off. The scan's steps now run against a 34s deadline, the last passes start by 30s, and the flood fill gets until 44s. The Boss sent MetaApi's rates (cloud-g2 $0.0127575 an hour): his copy card now shows the month's MetaApi hosting and the month after costs (trades + rebate − MetaApi). Which tier his account is on (g1 or g2) is still to confirm with him.

### 2026-12-01: Minute watcher stays inside 50 seconds (#417)
The trade watcher (/api/public/trade-signal-watch) timed out in pg_net about 40 times an hour: after the 12-second tracking passes, 16 independent jobs ran one after another. They now start together against one deadline (46s, `byDeadline` in run-by-deadline.ts), and the last tracking pass starts by 30s. A job not done in time reports "late" and runs next minute. Handover item 3 (check HFT live) is next.

### 2026-12-01: MetaApi is paid; the tally follows the real trades and the balance post goes last (#416)
The Boss: MetaApi isn't free (members pay it privately), so step 1 on /copy and the /copy card say so. Then, with a screenshot: the tally's last dot was red while the last trade closed +$0.76, and the close message came after the balance. The dots and win rate now come from the real closed MT5 trades whenever the real balance is shown (`realTradeForm`), the results post is re-posted under every copy bot trade message, and it notifies (was silent).
The Boss: MetaApi isn't free; he paid and members pay privately. Step 1 on the /copy page and the copy bot's /copy card now say MetaApi is a paid service members pay directly.

### 2026-12-01: Copy trading steps checked and made exact (#415)
The Boss: "verify that telegram has the exact correct steps". The copy bot's /copy card now has four numbered steps (MetaApi sign-up, copy the token from API access, paste it on ogbot.co.uk/copy signed in with the token, MT5 account number, password and server, then back to /copy to turn copying on and pick the risk), names the real Settings path to link Telegram (Settings → OG B0T on Telegram → Connect Telegram), and no longer calls MetaApi free (not verified). The /copy page says the same.

### 2026-12-01: Crosses auto-trade: profit currencies turned into dollars (#414)
The Boss: "Convert other currencies in the lot sizing so the crosses can auto-trade". `quoteToUsd` in `risk-sizing.ts` (tested) converts yen, euro, rand… into dollars at Vantage's live rate; sizing, TP1 and open risk use it, and a missing rate skips the trade. 18 crosses and gold crosses added with Vantage's contract sizes. Indices and gas stay signal-only (0.1 minimum lot).

### 2026-12-01: Members copy on their own MT5 with their own MetaApi key (#413)
The Boss: members with OG B0T on Telegram connect easily: links to get a MetaApi key with a clear video, a page to paste it, a 'save it safe' prompt, then the backend links their account to the copy bot; once connected, copy on/off, account balance and risk 25% (0.01–0.05) or 50% (0.1–0.5, balances over $500), gold kept smallest. New `/copy` page, `member-copy.ts` (tested), `member-copy.server.ts`, `member-copy.functions.ts`, the copy bot's `/copy` card (`mc:` taps), copies placed with the Boss's trade and closed when the signal finishes. No migration: one sealed `site_content` row per member. Video: 1 LTX clip + step cards, saved in OG Vault › OG HUB › OG B0T › MEDIA. Not yet tried end to end with a real member MetaApi account (none exists yet).

### 2026-12-01: The take profit follows the trailing stop, at Vantage too (#412)
The Boss (with an MT5 screenshot): "I want sl to start trailing when price hits 50% between entry n tp1" and "I want tp to keep moving up as sl follows". Arming at 50% was already the rule (`TP_TRAIL.ARM`), but only the bot's hidden stop moved, so Vantage's SL never did. Now an armed trail (`feeds.trail.follow`) moves the take profit too (`followingTp`: one TP distance ahead of the stop, never back, capped at 3x), and `trailAtBroker` sends both to Vantage in one change (throttled to moves of a tenth of the TP distance). The simple chat card shows the moving TP. Tests in `trade-signal-outcome.test.ts` and `simple-chat-card.test.ts`.

### 2026-12-01: The Boss's pair list: 27 more markets (#411)
The Boss sent a list of pairs "if my broker accepts it". Checked every symbol against Vantage's specification through `ogstreamz-metaapi`: all there except USDHKD (trading disabled); US30 is `DJ30.r`, NAS100 `NAS100.r`, GER40 `GER40.r`, natural gas `NG-Cr`. Added to `SIGNAL_MARKETS` and `BROKER_SYMBOLS` (Vantage candles), scanned a few per minute (`rotating`, `EXTRA_PER_PASS` 6) behind the 🌐 All other pairs switch. MT5 auto-trading stays on USD-priced pairs with confirmed contract sizes (now UKOUSD too); the rest are signals only for now. Fixed `usdPerLotMove` for oil (1,000 not 100,000). Checked with tsc, vitest and build.
### 2026-12-01: Signals chat: closed trades go at once, simple Entry / TP / SL cards (#410)
The Boss: "Remove closed trades as soon as they are done or expired. Only keep pending orders open, make the pending order display entry price, tp and sl. Nice n simple clutter free". `CLOSED_CARD_GRACE_MS` is now 0 and `tidyClosedCards` runs every 12-second pass, so a finished card (done, stopped or expired) leaves the chat within seconds. Live cards in the signals chat are edited to `simpleChatCard` (side, pair, timeframe, Entry, TP, SL, then Pending / In the trade with the price now), flagged once with `feeds.simple`. No trade data deleted. Tests in `simple-chat-card.test.ts` and `trade-signal-outcome.test.ts`.

### 2026-12-01: Signals chat: closed trades leave the chat (#409)
The Boss: "For ogbot signal group, delete the trades that have closed. Keep chat tidy". Every trade-signal-watch run now calls `tidyClosedCards` (`src/lib/trade-signal-tracker.server.ts`): a finished card in the signals chat (and its not-reached notice) is deleted 5 minutes after `closed_at` (`CLOSED_CARD_GRACE_MS`, `closedCardsDue` in `trade-signal-outcome.ts`, tested), then its `chat_id` is cleared; a pair with nothing in play also loses its leftover tracked update messages. No trade data is deleted. Checked with tsc, vitest and vite build.

### 2026-12-01: 3D wallpaper with the app's art in the margins (#408)
The Boss: make the wallpaper 3D without getting in the way of text or logos, with app images scattered in blank areas. WelcomeBackdrop adds a blue glow, edge embers and (1280px+ only) the app's art as tilted 3D cards in the side margins, parallax with the pointer and scroll, all under the smoky tint. Phones get no cards; the phone apps skip Signals and Vault. Checked with screenshots at 1440, 1920 and 390 wide. Next: a Meshy 3D model of the mascot through a hub function (RENDERING-TODO.md), shown to the Boss first.

### 2026-12-01: Stop four spreads from entry; rebate on the Boss's card only (#407)
The Boss: "set the SL further away from entry because the spread is too close for market execution" and "rebate is only for the Boss's eyes". MIN_STOP_SPREADS 2 → 4 (risk-sizing.ts; the lot is sized on the wider stop, so the dollar risk is the same), and the in-profit stop (rebateTrailStart) waits until it can sit four spreads behind the close price. The rebate this month (from the Boss's IB report: commodities ~£8.80 a lot, crypto ~£0.79) shows only on his Copy Trader B0T card under the balance; an unmerged change that put it on the group's results post was dropped. Built on top of the partner's #367–#399 (broker stops, HFT with rebate, flood rules).

### 2026-12-01: HFT carries the flood rules; up to 5 limit orders waiting in MetaTrader (#399)
The Boss: "only display hft mode which has build in flood rule. So remove flood button. As soon as u have a clear signal in mind feel free to add to limit order book inside metatrader, upto additional 5 limit orders. Remember to diversify pairs with highest confidence". The 🌊 Flood button is gone from the Telegram card and the website; floodOn() is now HFT's switch (the old flood setting no longer counts). The 10 counts open trades only. With HFT on, a clear signal still away from its entry (postOnce: not near enough for a market entry) goes in MetaTrader as a limit order, silently, after the same switch, strategy and gate checks a post gets; placeAutoTrade keeps at most LIMIT_ORDERS_MAX (5) waiting, one per market, and a stronger signal cancels and replaces the same market's weaker order or the weakest in the book (limitBookChoice in flood-rules.ts). Orders still expire on the signal's fill window, and the copy bot announces one when it fills.

### 2026-12-01: Copy bot keyboard and tidy chat, market entries announced silently, flood fills 10 slots (#398)
The Boss's batch. (1) Copy Trader B0T: each option tapped in the Boss's chat deletes the tap and the cards before it (worker-screens.server.ts: cards remembered in site_content "worker.screens.<bot>.<chat>"; the message carrying the bottom keyboard is never deleted). The bottom keyboard is now ⚙️ Copier settings + 🧪 BTC test trade (TEST_BUTTON, testTradeReply: the same request as the card's Test BTC), 👥 Copier users + 🧹 Purge & reset, then ⚡ Generate Signal Now + 💰 Close trades on one row. Manual trade is off the keyboard (/trade still works). The new keyboard appears after /start. (2) No more "I'm gonna buy … on a pullback": postOnce turns a limit or stop setup into a market entry at Vantage's live price once price is within a quarter of the stop distance of the entry, levels moved by the same amount (signal-entry.ts: nearEntry, shiftLevels, marketCard); until then it waits silently (scan note "waiting_entry"). The minute scan rebuilds every setup, so one that stops being relevant simply isn't posted. The trade and the post go together. (3) The copy bot's trade message is now "🟢 I have placed a buy on XAUUSD @ 0.02 lot" plus "📈 Now: +$1.20 in profit" / "📉 Now: −$0.80 in loss", edited every minute by followAutoTrades from the position's profit (liveAnnounce; message id in site_content "mt5.announce.<trade id>"), and "✅ Closed: +$0.70" at the end; the separate closed message still posts. (4) Flood mode merged with HFT: after the scan and the HFT steps, maybeFloodFill fills the slots left of FLOOD_MAX_OPEN (10) from every allowed market's 1-minute chart, strongest first, 70% floor, with half the engine's stop and targets at 1R/2R/3R of it (flood-rules.ts); the order's take profit is FLOOD_TP_USD ($2 after the spread). With flood on, the max-trades setting can't hold the account under 10. Each minute's scan refills closed slots.

### 2026-12-01: ⚡ Generate Signal Now scouts every market; the other pairs join the automatic scan (#397)
The Boss: "change the bottom button into generate signal which then scouts everywhere … and sends any pair signal from my broker. Also I have only seen btc n gold". The button is now "⚡ Generate Signal Now" (GENERATE_SIGNAL_TEXT; the old "⚡ Generate BTC Signal Now" still on screens works, isGenerateSignal). A tap, or a bare "signal" / "/signal", builds every SIGNAL_MARKETS market (gold, bitcoin, silver, EURUSD, GBPUSD, US oil) on 5-minute and sends the strongest (bestMarketAsk: a real trade beats a bias read, then the higher confidence); "signal btc" / "signal gold" still pick one market. Applies in OG B0T's DM, groups, the signals chat and the worker bots' DMs. Why no other pairs had posted: scanAndBroadcast only ever scanned BROADCAST_MARKETS (gold, bitcoin), so the "🌐 All other pairs" switch had nothing to let through. The full scan now adds the other signal markets while that switch is on (extraScanAsks); the extra steps (hedges, reversals, desk scouts) stay gold and bitcoin.

### 2026-12-01: MT5 trades unblocked: spread scanner inside MetaApi's limits, no far-off orders (#396)
The Boss: "my meta account hasnt done any trades" (screenshots: history with only deposits, one gold buy limit at 3,638.99 sitting unfilled). The hub logs showed MetaApi answering 429 ("too many unexisting or undeployed trading accounts") on current-price, even for XAUUSD and GBPUSD: the spread scanner read about 25 symbols a minute, some that Vantage doesn't have (OJ-Cr, Coffee-Cr), and MetaApi rate-limits not-found calls. With no quote there's no spread, and placeAutoTrade skips every trade ("the broker's spread isn't known yet"). Now recordSpreads reads only the six signal markets (scannedMarkets), one at a time; brokerQuote remembers a 404 symbol for a day and waits two minutes after a 429. placeAutoTrade also skips a waiting (limit or stop) order whose entry is further from Vantage's price than four stops or 0.6% (entryNearPrice in risk-sizing.ts), so stray orders like that buy limit aren't placed again. The existing buy limit expires by itself, or the Boss deletes it in MT5.

### 2026-12-01: Manual trade: stop and target set in dollars of profit (#395)
The Boss: "show it in 3usd profit instead of price movement". With a lot picked, the card shows only dollars ("🛑 Stop: lose $6.00 if it goes against you", "🎯 Target: make $12.00 profit"), the − and + buttons move them $1 at a time at that lot (mt:slusd / mt:tpusd), and changing the lot keeps the same dollars. The spread-safe minimum price move still applies (on bitcoin 0.02 lot that is about $1). With a risk % instead of a lot, it still shows the price move.

### 2026-12-01: Manual trade: stop and target worded as money first (#394)
The Boss: the stop and target limits are right but the wording confused him. The manual trade card now says "🛑 Stop: lose about $6.00 (price moves $3)" and "🎯 Target: make about $12.00 (price moves $6)", and the buttons read "🛑 Lose $6.00" and "🎯 Make $12.00" (moveUsd: price move × contract size × lot). With a risk % instead of a lot it still shows the price move. The limits and steps are unchanged.

### 2026-12-01: Copy card explains every button and lists each open trade (#393)
The card message now lists each open or pending trade on the Boss's account under the balance: symbol, side, lot, entry, stop, take profit and live profit from the broker (or "waiting to fill"), up to 10 with a count of the rest (openTradeLine, Board.account.trades from mt5_trades and MetaApi /positions). Every button has a one-line description: pairs posted, AI desk, lot size, copier markets, max trades, late, hold, charts, HFT, flood, test BTC and refresh.

### 2026-12-01: Copy card layout: short labels, nothing cut off; hold explained (#392)
The Boss asked what "Hold" means and for a better layout. Telegram splits a row evenly, so the long middle labels were cut off. The card now uses short labels (✅/⬜ for switches; "🔢 Max 10", "⏳ Hold off", "⏱ Late 5m", "📊 Up to 1h"), puts Signals and Copy on one row, HFT and Flood on one row, and the AI desk and the BTC test together. The card text explains each setting in one line, including hold (a trade still open after that many minutes is closed at market; off means no time limit). Button actions are unchanged (the wiring test still passes).

### 2026-12-01: HFT learns: weak setups are paused on the Boss's MT5 account (#391)
While HFT is on, placeAutoTrade skips a setup on a market once it has at least LEARN_MIN_TRADES (8) closed trades with a negative average profit (hft-learning.ts, hftLearnedBlock over the last 300 closed trades). It only removes trades; it never changes a stop, a target or a lot. Pauses lift as the record recovers. Not built yet: learning from the shadow trades, tuning stops or targets from the record, and a scorecard view on the card.

### 2026-12-01: Copy card wiring audit: Telegram routing fixed, max trades on the Boss's MT5 account (#390)
Audit of every card button (manual trades excluded). Fixed: the Telegram card handled time frames (ef:) and the BTC test button through the panel handler, so those taps did nothing; they now go through applyCopierAction, the same as the website. The Boss's MT5 account now obeys the card's max trades (maxTradesNow in placeAutoTrade), as the copier does. Checked as wired: signals (group master), copy pause, AI desk check (signal-broadcast), lot range (copy-feed), gold/bitcoin/all pairs (groupAllows), late joining (og_copier.py reads maxLateMinutes), max trades in the copier (og_copier.py MAX_OPEN), HFT/rebate (quick-profit mode), flood, hold time on the Boss's MT5 account (followAutoTrades), time frames (scan route), BTC test (watch route). Gap: the Windows copier does not apply hold time. Not done: 30-minute charts.

### 2026-12-01: Hold time, max trades in steps of 5, Boss BTC test trade, card wiring test (#389)
The Boss: the − and + row is the trade hold time (off, or 5 to 60 minutes in steps of 5); a trade still open after its hold time is closed at market (followAutoTrades, holdExpired). Max trades moves in steps of 5, 5 to 20 (nextMaxOpen). A Boss-only "🧪 Test BTC trade" button on the card requests the existing one-off test trade (0.01 BTC, now with the broker stop). Wiring: the website accepted neither the late-joining buttons nor the card's own actions; copy-card-wiring.test.ts now checks every card button is accepted. Not done: charts up to 30m (the candle timeframe type needs 30m). The live test has not been run: the Boss presses the test button after the Lovable publish. Checks: typecheck, the full suite (1215 passed), the build.

### 2026-12-01: Copy card stage 3: balance hidden when copy is off; manual trade lot − and + (#388)
The Boss: when copy is off the signal group's results don't show the account balance (signal-chat.server.ts). The manual trade lot is now − and + (nextManualLot: 0.02 steps up to 1.0, then 0.1 steps; default 0.02), replacing the fixed lot buttons. Checks: typecheck, the full suite (1212 passed), the build. Not done: the website strategy list still shows trade-type switches; 30-minute charts.

### 2026-12-01: Copy card, stage 2: chart time frames 1m to 60m, max trades up to 20 (#387)
The Boss: time frames from 1m to 60m with − and +, and the max-trades button up to 20 with HFT on. The scanner reads every chart up to the largest one chosen (engine config frameMax, steps 1, 5, 15, 60 minutes; framesUpTo and applyFrameTap in engine-config.ts; the scan route uses them). The copier cap is the max-trades button, up to 20, with or without HFT (copierMaxOpen). 30-minute charts need the candle type extended; they are not in the steps yet. Checks: typecheck, the full suite (1210 passed), the build.

### 2026-12-01: Copy card, stage 1: order, account lines, HFT with rebate, no trade-type switches (#386)
The Boss asked for the card in this order: balance and open trades, win-rate tally with ticks and crosses, signals on or off, copy on or off, lot size range, pairs with All pairs as one option, max trades with − and +, late joining, then one HFT switch that is rebate mode. Trade-type switches (sniper, hedges, range hedge, patterns) are off the card: they stay on and only the master copy switch gates trades. HFT and rebate mode are one switch (cs:hft sets both hft and useBrokerStop). Not yet: time frames 1m to 60m, max trades up to 20 (stage 2), balance hidden when copy is off, and the manual trade simplification (stage 3). The website strategy list still shows the trade-type switches.

### 2026-11-30: Telegram menu for other users; PRO package expiry shown as stream profile expiry; Vault pass status (#385)
The Boss: simplify the menu for other users (no signal controls), show the PRO package expiry labelled "Stream profile expiry", and show Vault pass active or inactive. Done: the "/" command list and the help text drop /signals and the old /vip name; the /pro reply and the menu button say "Stream profile expiry"; the /pro reply shows "Vault pass: active or inactive" (from vip_pass_purchases; logins are never shown there). Not done: the bottom bar still shows the generate-signal button to everyone (it is covered by six flow tests and set at several call sites; the Boss needs a separate bar); manual trade simplification; a full check that every Telegram control matches the signal group. Declined: collecting streaming logins in Telegram and sharing a login list with Vault buyers.

### 2026-11-30: Diversified MT5 pairs: silver, EURUSD, GBPUSD, USOUSD (#383)
The Boss: "try and do different pairs, don't be strict, diversify but prioritise confidence". The MT5 account now trades gold, bitcoin and the four broker-priced pairs. Each pair must match Vantage's own contract size (the hub now reads /symbols/{s}/specification, deployed as version 16). Flood mode allows at most two trades per market. Not built: ranking competing alerts by confidence within the flood slots, and replacing a closed trade within a minute.

### 2026-11-30: Entries database, trade frequency, and three more markets scanned (#382)
The Boss: "do what u need to", then the engine. Migration 20261130010000 adds flood and spread_at_entry to mt5_trades (needs applying in Lovable, the database is theirs). Trades record both (best effort). trade-frequency.ts counts trades per day with flood on and off, and getMt5Status returns it. EURUSD, GBPUSD and USOUSD are scanned (SIGNAL_MARKETS, Vantage candles first). The MT5 account still trades only gold and bitcoin, because the other contract sizes are unconfirmed (an earlier change had let silver through; corrected). Checks: typecheck, the full suite and the build.

### 2026-11-30: Spread scanner covers every instrument in the universe (#381)
The Boss: "Do scanner". recordSpreads (broker-quotes.server.ts) now reads the live bid and ask for every instrument in pair-universe.ts, once a minute, read only, and keeps each hour-of-week average in site_content signals.spreads. Not built: flood-mode frequency measurement (needs a flood flag stored with each trade), replacement entries within a minute, per-pair pattern learning and an entries database (the last needs a migration Lovable must apply).

### 2026-11-30: Flood mode: at most 10 MT5 trades open or pending (#380)
The Boss: "10 open at any 1 time". A Boss-only switch in the copy card and the website Strategies list (off by default). While on, placeAutoTrade skips new MT5 trades at 10 open or pending. It does not add alerts yet. Not built: automatic spread scanning and the pre-order grid. Checks: typecheck and the full suite (1207 passed).

### 2026-11-30: All Vantage commodities and oil listed; rebate mode focuses on entries (#379)
The Boss: "Use all of them pairs" (the three Vantage symbol screenshots), and rebate mode should turn off all other modes and focus on maximum entries. Every instrument from the screenshots is in pair-universe.ts; null contract sizes mean listed but not traded. Rebate mode (cs:stop:off) turns the sniper, hedges, range hedge, patterns alongside and the AI desk wait off, and turns high-frequency on (rebateFocus in engine-config.ts). Not yet: the engine does not scan these instruments (only gold, bitcoin and silver), and most contract sizes and pip values are unconfirmed.

### 2026-11-30: Oil symbol corrected to USOUSD (checked on the Vantage symbol list)
Silver is XAGUSD on Vantage (confirmed). WTI oil is USOUSD, so the pair list uses that name. Contract sizes and pip values are still unconfirmed.

### 2026-11-30: Silver in the engine (#377)
The Boss: "Ok do it". Silver (XAGUSD) is now in SIGNAL_MARKETS. Its candles come first from Vantage through the hub's historical route (Instrument.broker, brokerCandles, source "Vantage"); the Yahoo silver futures remain the fallback. The pairs switch starts off, so nothing posts until the Boss turns it on. Not verified against the live account: the Vantage XAGUSD candle read, and the symbol name. Known cost: the scanner now also builds silver plans each cycle, which may use AI budget even while the switch is off. Oil is not in the engine yet. Checks: typecheck and the full suite (1203 passed).

### 2026-11-30: Market switches for gold, bitcoin and all other pairs; commodities in the universe (#376)
The Boss: commodities pay the most; add a Telegram toggle for all pairs, next to gold and bitcoin, and make sure every toggle works. Gold and bitcoin switches had stopped gating anything on 2026-11-28; groupAllows now checks the posting switch, then each market's own switch. Added the pairs switch (eg:pairs), buttons on the Telegram card and rows on the website panel, and silver (XAGUSD) and oil (USOIL) to the universe. Silver and oil symbol names, contract sizes and pip values are unconfirmed. The copy card's market buttons (cs:mk) and lot bands were not traced end to end. Checks: typecheck and the full suite.

### 2026-11-30: Pair universe and broker candles, foundation (#375)
The Boss: "Build the pairs", ranked by rebate and confidence. This is the foundation only: the hub function ogstreamz-metaapi (version 14) now also reads MetaApi historical candles (read only, startTime and limit as the only query keys). src/lib/broker-candles.ts parses them (pure, tested). src/lib/pair-universe.ts lists EURUSD, GBPUSD, AUDUSD, NZDUSD and ETHUSD with Vantage contract sizes and the rebate terms from the Introducer Appendix (pips per lot for forex, $15 per million for crypto), ranked by rebate per lot. risk-sizing.ts knows their contract sizes. Not built yet: the engine does not trade these pairs (SIGNAL_MARKETS is still gold and bitcoin), no confidence ranking, and the pip value of gold and silver under the rebate terms is unconfirmed. Compliance note: the Introducer Agreement clauses 4.11, 4.19(c), 4.24, 6.8(f) and 6.8(k) bear on rebate-driven scalping and on posting signals to a group; the Boss says it is for bot users, not his own account, and asked to proceed.

### 2026-11-30: MT5 account risk sizing and broker stops (#373)
The Boss: each order gets its stop loss and TP1 at the broker; the lot comes from the live balance and a 10/25/50% account risk shared by every open trade; TP1 grows 50% per step of risk; quick scalps (0.02) sit outside the budget. Built: src/lib/risk-sizing.ts (pure, tested), placeAutoTrade reads the live balance, the risk setting and the live spread. Not built yet: $4 trailing start, runner stop at halfway to TP1, the quick scalp, removing the Telegram lot card. The risk toggle is built (Signals controls, replaces the lot-range picker). Checked: typecheck, vitest (1194 passed), build.

### 2026-11-30: Home: CoDUB and Squishy City cards (#372)
The Boss (via the CoDUB Claude session): "Add codub and squishi city as cards on home page". Two family app cards sit between OG Carrom and the OG Keys teaser on the members' home and the welcome page (`src/components/home/FamilyAppCards.tsx`, art `src/assets/og-codub*.webp` and `og-squishy-city*.webp`). CoDUB opens codub.download and is website only, since its plans are paid by card (native-policy); Squishy City opens squishy.city and shows everywhere. Both open in a new tab. Checked with tsc, vitest and vite build, plus desktop and phone screenshots.

### 2026-11-30: Results post: balance first, then the tally (#371)
The Boss: "write balance in first line followed by the tally followed by rest of message". With a balance, the results post now opens with the balance, then the win-rate tally, then the rest. Without one, the post keeps its old order. Checked: typecheck, signal-record and signal-chat tests. Full suite and build run before the PR.

### 2026-11-29: Bitcoin reversals pile on (#370)
The Boss: "let it pile on positions, no problem with btc". reversalRoom no longer caps bitcoin reversals; gold keeps the two-per-market cap. The daily brake still counts closed trades only, so open positions can stack. Checked: typecheck and the reversal and broadcast tests. Full suite and build run before the PR.

### 2026-11-29: Bitcoin trades on every chart again (#369)
The Boss: "should trade again", and "stop loss on profit". The 15-minute and 1-hour limit on bitcoin (#366) is removed; bitcoin still never posts "Liquidity sweep & reclaim". A bitcoin trade that hasn't cleared the spread stays open; once it is in profit after the spread its stop moves to profit (#365), closed at market by the bot. Checked: typecheck, the two strategy test files (22 passed). Full suite and build run before the PR.

### 2026-11-29: Trading strategy: gold for volume, bitcoin 15m/1h only, slow growth (#366)
The Boss asked for a strategy that maximises trades and grows the balance slowly, after a screenshot showing Vantage's ~$17 bitcoin spread. Built on the record (gold profitable on every chart; bitcoin's 1m/5m losing) and the HFT lab: `trade-strategy.ts` blocks bitcoin below 15 minutes and its losing setup (followed silently), and on the Boss's account gold needs a balance over $300, the lot grows 0.01 per $250 gained, and a 3% daily brake stops new orders. Rebate counting waits for the rebate rate. Real account so far: 17 bitcoin trades, 6 wins, −$2.53.

### 2026-11-29: Rebate mode: trail at once instead of closing, gold above $300 (#365)
The Boss renamed the switch to Rebate mode and changed #364: a trade in profit after the spread no longer closes at once, it gets a trailing stop straight away (start one spread past the entry once two spreads in profit at the close price, then the gain trail), so more trades win. Gold joins only with a balance over $300 (trading account, else test account). The 1-minute reversal entries stay. Tests in quick-profit.test.ts.

### 2026-11-29: Safety stop OFF = quick profit, for the rebate (#364)
The Boss: with the safety stop off, trades close as soon as they're in profit and another opens on the 1m candle reversal, to raise the trade count for the rebate. `quickProfitOn` (useBrokerStop explicitly false): the tracker banks every filled trade once in profit after the spread (as a win, "⚡ Banked in profit"), and the reversal step runs on 1-minute candles even without HFT. It was already off, so it is live on publish. Labels updated. Tests in quick-profit.test.ts.

### 2026-11-28: No "real account" in Telegram (#363)
The Boss: "Don't keep displaying the word real account in Telegram, no need at all ever." The results post's balance line is now "💰 Balance: $…", the purge card says "💰 Account balance $…" and "Account connected", and the Copy line says "the group's results show your account" (same wording on the website). Added to the house rules in CLAUDE.md.

### 2026-11-28: Close ALL trades, and both closes hit Vantage at once (#362)
The Boss wants to close all profitable trades and all trades with one button in the Copy Trader B0T. The 💰 Close trades card now has 🛑 Close ALL (two-tap confirm) beside Close all in profit, shows his Vantage positions, and both close the bot's Vantage positions at market straight away (`closeMt5Positions`; his own MT5 trades untouched) before the tracker closes the signals (Close ALL: winners as wins, the rest as called off). Tests in close-trades.test.ts.

### 2026-11-28: One-off MT5 test trade (#361)
The Boss asked for a manual 0.01 lot test trade. Claude can't tap Telegram or the site, so a one-shot request (`site_content` `mt5.testTrade`, fresh for 10 minutes, deleted before placing) makes the minute watcher place one 0.01-lot market order (bitcoin, buy) with a ~$1 take profit at Vantage and the hidden stop ~$1 behind, labelled TEST, not announced. Result in the watcher's reply (`testTrade`) and in `mt5_trades`.

### 2026-11-28: MT5 orders no longer refused: clientId format (#360)
The Boss's first real order (09:22, BTC sell limit) was refused by MetaApi with "Validation failed". MetaApi's docs: clientId "must follow `${strategyId}_${positionId}_${orderId}` format", and comment + clientId at most 30 characters; ours was `ogb<base36>`. Now `clientIdFor` sends `OG_<tag>_1`. The rest of the request matches the docs (openPrice and expiration for pending orders, no stop loss, TP optional). The Boss has set METAAPI_REGION to london and the account is connected; Signals and Copy are both on.

### 2026-11-28: Two switches: Signals and Copy (#359)
The Boss asked for one signals on/off and one copy on/off per user. SIGNALS (`group.posting`) is now the only thing that starts or stops signals (per-market group switches removed). The Boss's COPY keeps `copy.settings.paused` and `mt5.autotrade` in step from the card, the switchboard and the MT5 panel; results show real while on, demo while off. Members: one 🤖 COPY switch of their own (the Boss's copy no longer pauses them), no lot/pairs (the Boss chose "copy on/off only"); manual trades unchanged and private. Boss's "Every switch" list updated. MetaApi region checked: live prices are coming through (London works); the 09:22 "Validation failed" order is still to look at.

### 2026-11-28: OG B0T's own posts keep its group presence right (#358)
#357 live, flag still false: the typing fallback failed too, while OG B0T kept posting in the signals group (its nudge at 18:26, message 8704), so the connection it posts through likely doesn't allow those membership calls. Now any successful OG B0T post into a group marks it present (`gafferPosted`), and only a clear "not a member/kicked/chat not found" counts as gone. The signals group's stale flag was set back to true in the database at 18:31 (one row; OG B0T had posted there minutes before); the scanner ran again at once (40 checks a minute, "copy bot has it").

### 2026-11-28: Presence check that works when getChatMember fails (#357)
#356 was live but the flag stayed false: the self-heal's `getChatMember` (the same call the Boss's group sync makes) isn't answering "member" for OG B0T in the signals group, though OG B0T posts there fine; that call is the likely source of the 09:23 "left". `gafferInChat` now falls back to a silent `sendChatAction` "typing" when the member lookup fails, and the Boss's group sync uses it and never records "gone" on an unanswered check.

### 2026-11-28: Signals stopped: stale "OG B0T left the group" (#356)
Found while checking #355: since about 11:55 every scan skipped with `gaffer_not_in_group` and nothing posted. `telegram_managed_groups` had OG B0T as not present in the signals group since 09:23 (two minutes after the 09:21 purge), yet OG B0T posted its bored nudge there at 17:25. With privacy mode on it rarely gets a group message that would mark it present again. `managedGroup` now asks Telegram (getChatMember, at most every 5 minutes per chat) when the row says not present, and puts the row right. What flipped it at 09:23 is unknown (a my_chat_member or left_chat_member update around the purge).

### 2026-11-28: No stop loss at Vantage: the bot holds it (#355)
The Boss: "orders go to Vantage, it's all manually sent unless it's TP. Only the TP is set at Vantage and moved as we chase it, with the stop loss slowly behind." The MetaApi auto-trader no longer sends a stop loss: `tradeRequest` sends the take profit only, `moveStopToEntry` moves only the hidden stop in `mt5_trades.stop_loss`, `moveTakeProfit` modifies the take profit alone, and the new `guardHiddenStops` (every 12-second tracker pass) closes a position at market when Vantage's bid/ask reaches the hidden stop or its signal has ended. The Windows copier was already hidden-stop by default (`use_broker_stop` false). Tests in mt5-autotrade.test.ts.

### 2026-11-28: MT5 trades go out with the alert (#354)
The Boss: "place trades instantly and announce simultaneously in the signal group; a super fast scalp takes priority". The MT5 order used to be placed after the alert posted and after the follow bookkeeping (timing, clearing the older card, tracking, the results post). Now `postOnce` starts `deps.trade` as the card goes out; a 1- or 5-minute scalp's order is sent first and the post follows at once. Every scan path passes `trade`; `follow` keeps calling it first as the backstop for manual trades (`mt5_trades.setup_key` is unique, so never twice). Live state: auto-trading is on; the only order so far (09:22, BTC sell limit) was refused by MetaApi with "Validation failed" (before #353's error logging, so no detail). Not changed, flagged to the Boss: orders carry the stop loss and take profit at the broker, against the house rule.

### 2026-11-28: MT5 link label and hub error logging (#353)
The MT5 status no longer says "connected" just because the hub answered: MetaApi answers from its last known data while the broker link is down, so the site says "not confirmed (check MetaApi)". The hub function `ogstreamz-metaapi` (version 5) now logs MetaApi's error replies with the call, the status and the message (cut to 160 characters), never the token. Checked: typecheck, vitest, build. The live account still shows Disconnected in MetaApi (broker login), so the status will stay unconfirmed until it connects.

### 2026-11-28: MT5 status reads the hub (#352)
With no local MetaApi token, the MT5 status no longer shows "no token" or "not linked" just because the bot has no saved link. `linkState()` reads the hub's account-information and shows the account it trades on (login, server and mode from MetaApi, `linkFromHubInfo`), so the status and balance follow the hub account. The connect form says that new accounts can't be added from the site yet, instead of asking for a token the site doesn't have. Checked: typecheck, vitest, build. Not checked against the live account, which is still Disconnected in MetaApi (broker login, not wiring).

### 2026-11-28: MetaApi through the OGSTREAMZ hub (#351)
The MetaApi token now lives only in the hub: the `ogstreamz-metaapi` Edge Function (supabase/hub/functions/ogstreamz-metaapi, deployed with JWT checks off, callers checked as hub servers) forwards a fixed list of account calls for the one account in its own secrets. OG B0T no longer needs a MetaApi token of its own: `metaApi()` in mt5-autotrade.server.ts calls the hub through `hubFunction()` (ai-keys.server.ts) whenever METAAPI_TOKEN is not set here, so MT5 no longer depends on Lovable secrets. A local token still works as before. Checked: the hub returns 401 to unauthenticated calls. Not yet tested on the authorised path against the live account.

### 2026-11-28: Connect the MT5 account online (#346)
The Boss asked for the bot to connect to a demo or live MT5 account online, from the Copy Trader B0T's Telegram chat and from the Signals settings. New `mt5-link.server.ts` creates the MetaApi cloud account from a form (password never stored), makes it the bot's account and shows the status. The Boss's chat on the copy bot gets the status and a Connect button to the secure form; others see the same reply as before. Demo first; live only after typing LIVE. Note: `mt5-account.server.ts` is the copier's token check, unchanged. Not yet verified against MetaApi's live provisioning API.

### 2026-11-28: Real MT5 account on the signals results post (#345)
The Boss asked for the real MT5 account to be linked online (MetaApi, no PC) and for the signals group's results post to show the real account instead of the demo once it's trading. `realAccountLine` reads MetaApi's balance while auto-trading is on, and `refreshScore` shows it in place of the demo line; the demo stays when MetaApi is unlinked or auto-trading is off. Tests: src/lib/real-account-line.test.ts. Not yet verified against a live MetaApi account (no token in this session): check the results post after the next real trade.

### 2026-11-28: Username and email required at sign-up (#344)
The Boss: sign up with Google, email or username; Google needs no email; everyone needs a username; username accounts need an email; existing username accounts stay and are asked for an email when they sign in. Create account now asks for a username and an email (confirmation link sent straight after); Google accounts must pick a username (prompt can't be closed); older username-only accounts get "Add your email" on each sign-in (postponable). Details in AGENTS.md. Correction to #343's note: the "26 Apple-only accounts" count came from the OGSTREAMZ hub, not OG B0T's own auth project (Lovable Cloud, not reachable from Claude), so OG B0T's real Apple-only count is unknown.

### 2026-11-28: Apple sign-in removed (#343)
The Boss asked to remove Apple sign-in. The welcome page now offers only "Continue with Google" (full width) plus username/email; the Apple button and icon are gone, and the privacy, trust and change-password wording says Google only. 26 accounts were Apple-only (last Apple sign-in 17 Oct); the Boss chose complete removal knowing they can no longer sign in. Code that recognises existing Apple identities (username prompt, setup reminder) stays, harmless. The Apple provider is still switched on in the hub's Supabase Auth settings; turning it off there is a dashboard step.

- **Boss's Claude · 2026-11-26 · #342** · Stripe: OG B0T's own webhook
  had refused live events since 22 Nov (a £50 PRO Yearly purchase); it now
  tries every saved signing secret. Event handling moved to
  `stripe-events.server.ts`; checkouts carry `metadata.app = "og_bot"`;
  a minute collector takes OG B0T's events from the hub's shared webhook
  (`og_bot.stripe_events_pending`), so payments no longer depend on the
  direct webhook. The 22 Nov events were relabelled og_bot on the hub.

- **Boss's Claude · 2026-11-25 · #341** · Apple sign-in: #340 changed
  the Google/Apple return address to `ogbot.co.uk/library`; no Google or
  Apple sign-in has been recorded since (last Apple 2026-11-23). Back to
  the plain address that worked; the home page forwards to the Music hub
  once (`src/lib/after-sign-in.ts`).
- **Boss's Claude · 2026-11-24 · #340** · Calm sign-in: members land
  on the Music hub (/library) after signing in; the setup checklist pop-up
  is replaced by one slim header reminder (`SetupReminderBar`: Telegram,
  then recovery email, each until done); the PRO trial pop-up, the PRO ID
  prompt and the install prompt wait for the second visit
  (`src/lib/visits.ts`).
- **Boss's Claude · 2026-11-24 · #339** · Battle Zone posted
  Pollinations' "not enough credits" notice as a clapback. Provider notices
  in a 200 now count as failures (`isProviderNotice`, `ai-notice.ts`) and
  the next key is tried; Groq/Gemini 429s only skip that model; a second
  free hub Gemini model; and when every free AI fails the Battle Zone posts
  a no-AI `houseClapback` instead of an error. Hub logs: Groq 429 on both
  keys and Gemini 429/503 before Pollinations. Still free AIs only.
- **Boss's Claude · 2026-11-24 · #338** · Battle Zone was slow and
  answered like a private chat. Now it's a group cuss battle
  (`groupRoomNote` in `battle-prompts.ts`: names the others in the ring,
  drags them in, gangs up, hits the speaker's exact words, no help-desk
  tone), for members and guests. Faster: free-only Foul Mouth races the
  swearing model against the other free models after 3 s
  (`aiTiming.freeHedgeMs`, `chatPlan` backup) instead of queuing 10 s
  timeouts; also speeds up Telegram group battles. Still free AIs only.
- **Boss's Claude · 2026-11-24 · #337** · Battle Zone insults again: its
  clapbacks (members and guests) are free-AI only like the group battles
  (house rule; paid Gemini used to win the 5-second race and reply
  politely), and a soft free reply gets the swearing top-up
  (`ensureFoulFlavour`, never at a friend).

- **Boss's Claude · 2026-11-24 · #336** · AI keys: hub (Supabase) first,
  Lovable keys as backup; Pollinations (credit-billed) moved behind Groq and
  the hub's free Gemini; the signals AI desk off keyed Pollinations (it was
  the main drain and logged nothing); every AI call now named by feature in
  `ai_usage_log` and the Boss's usage panel shows every provider; memory
  notes skip signal requests. Hub logs showed `ogstreamz-ai` unused all week.
  Needs `OG_HUB_SERVICE_KEY` in Lovable for the hub to be used.

- **Boss's Claude · 2026-11-23 · #335** · Foul mouth checked end to end
  (the Boss asked). Fixed: one shared rule `foulAllowed` (the website chat
  missed the `boss`/`dev` roles); the trade hold line re-checks access
  instead of trusting the page; the chat page no longer shows foul mode to
  members who aren't allowed it; a clean-mode safety net masks strong words
  (`maskSwears`, og-clean.ts) when foul mouth is off; song screens no longer
  flip OG B0T's chat switch and songs follow only their own language setting.
  "pro" added to the Telegram account-question trigger. No migrations.

- **Boss's Claude · 2026-11-22 · #334** · Copy Trader B0T "💰 Close trades"
  (Boss): close all trades in profit (the tracker closes them at the live
  price as wins, test account and copiers follow) or close half of each on
  the copiers. No migrations.

- **Boss's Claude · 2026-11-22 · #333** · Phone apps store-safe check: the
  Signals Control Room now redirects in the apps, and every link to the
  website-only trading pages (nav, dashboard pills, search, Every switch,
  Settings switchboard) is hidden there (native-policy pathAllowed). Website
  unchanged. No migrations.

- **Boss's Claude · 2026-11-22 · #332** · Manual trades for everyone: one
  card for the Boss and members, with a hidden trailing stop (server-side,
  never on the order book; og_copier never sends the stop to the broker).
  The Boss's still go to the signals chat; a member's go only to their own
  copier, tracked with updates in their private chat, and never count in
  the record or learning. No migrations.

- **Boss's Claude · 2026-11-22 · #331** · Members get the Copy Trader B0T:
  OG B0T /signalbot and the purchase message give the link; members' /start
  shows their keyboard and card, where they set their own lot range and
  pairs (on their key, merged into only their feed). No migrations.

- **Boss's Claude · 2026-11-22 · #330** · OG SIGNAL BOT app: one exe
  (OGSignalBot.exe from build_stick.bat) with a first-run wizard: sign in →
  access and expiry checked with ogbot.co.uk (new read-only
  /api/public/copier-status) → renew if needed → find or install MT5 → MT5
  login once → Start, days left re-checked every 10 minutes. Screens checked
  in a virtual display. The Boss builds the exe on Windows, zips it, uploads
  it and pastes the link in the Control Room. No migrations.

- **Boss's Claude · 2026-11-21 · #329** · OG SIGNAL BOT: 30-day passes bought
  on /copier itself (1–12 at once, stacking on the expiry; claim while
  free), config.ini needs no editing (token in, dry_run false, broker
  symbol suffixes found by og_copier), and a zip download link the Boss sets
  in the Control Room (download → OGCopier.exe → sign in → Start). Waiting
  on the Boss's portable zip on Cloudflare. No migrations.

- **Boss's Claude · 2026-11-21 · #328** · OG SIGNAL BOT TOKEN free for a
  limited time: while its price is 0 the store card says FREE / Claim free
  and the claim goes straight onto the account (one per token, again when
  3 days or fewer are left). The price was set to 0 in the database after
  this went live; a price put back ends it. No migrations.

- **Boss's Claude · 2026-11-21 · #327** · A fully refunded OG SIGNAL BOT
  TOKEN switches the buyer's token off (webhook charge.refunded →
  refundSignalToken). No migrations.

- **Boss's Claude · 2026-11-21 · #326** · After paying for the OG SIGNAL BOT
  TOKEN the return page says so and links to /copier (the store item's perk
  comes back from reconcileCoinSession). No migrations.

- **Boss's Claude · 2026-11-21 · #325** · OG SIGNAL BOT TOKEN store card uses
  the OG Signals art. The store item itself (category "OG SIGNAL BOT",
  slug og-signal-bot-token, perk signal_token, £29.99 for 30 days, card
  only) was added to the database after this went live. No migrations.

- **Boss's Claude · 2026-11-21 · #324** · Signals Control Room: /admin/signals
  is one page (switchboard + scan status, purge & reset, OG SIGNAL BOT
  tokens with pairing, record, bot links, web page switch) with the deep
  tools as hidden tabs behind a "More tools" row (old links still land).
  MT5 auto-trading moved to its own hidden tab. No migrations.

- **Boss's Claude · 2026-11-21 · #323** · OG SIGNAL BOT TOKEN, the sales
  side: store perk `signal_token[:days]` makes or extends the buyer's copier
  key tied to their account (webhook → grantSignalToken), the member's
  `/copier` page (token shown once, config.ini, file downloads, setup), the
  copier files served from tools/mt5-copier, website only. The store item
  itself is added in the next step. No migrations.

- **Boss's Claude · 2026-11-18 · #322** · Notes: the Boss chose the
  OGSTREAMZ hub's free plan for OG B0T's database (shared keys with the
  vault and others); hosting still open, free routes written up in the
  plan. Steps 3 and 4 later. No code changes.

- **Boss's Claude · 2026-11-18 · #321** · Sports Guide group goes quiet:
  the random banter every 3 hours is off (`SPORTS_BANTER_ON`), and OG B0T
  only answers questions (`isQuestion`) about games or put to it. Feed
  mirroring and members' private reminders unchanged. No migrations.

- **Boss's Claude · 2026-11-18 · #320** · "Leave Lovable" added to the
  Boss's to-do list (Planned), with the database decision first in the
  plan's Boss's to-do. Live checked after the credits top-up: signals back
  from 14:08, every minute job answering since 14:10, bots answering.

- **Boss's Claude · 2026-11-18 · #319** · Notes only: the Boss's Claude
  leads leaving Lovable now (steps 3–5, on hold until the Boss asks). Why:
  the Lovable credits ran out on 2026-11-17 and the live database stopped.
  Plan notes added (Supabase Pro not the free hub, step 2 to bring up to
  date, Workers Paid needed, keep pg_cron). No code changes.

- **Boss's Claude · 2026-11-17 · #318** · Copy bot purge runs straight away
  from the tap again (about 4 s; it waited up to a minute for the watch
  run). The watch run stays as the backup, and a claim cut off for 2 min is
  run again. No migrations.

- **Boss's Claude · 2026-11-17 · #317** · HFT lab prices: Binance answers the
  live server 403 (now rested 30 min after a refusal) and OKX 429 (now a
  pause between pages, up to 3 retries, 8 s a market at most); scoring
  starts from 400 seconds so rapid fire runs on partial pages. No
  migrations.

- **Boss's Claude · 2026-11-17 · #316** · HFT lab: "no data" now says why
  (each source's HTTP status or error), since both Binance and OKX give the
  live server nothing while working from a Claude sandbox. No migrations.

- **Boss's Claude · 2026-11-17 · #315** · Copied lots capped by risk: a
  stop may lose at most 2% of the balance (1% in HFT), after the band rule,
  except manual trades (riskCapLot in copy-feed.ts, risk_cap in
  og_copier.py). Gold on the large band with HFT goes from 0.5 to 0.01 lot
  on $1,000. The Boss needs the new og_copier.py. No migrations.

- **Boss's Claude · 2026-11-17 · #314** · HFT lab rapid fire: the Boss's
  "2 trades every 3-5 seconds, no open limit, close on small profits"
  measured live (rapid-scalp.ts, site_content signals.rapidlab), four
  versions incl. a coin-flip yardstick, on the HFT lab page. Lab only, never
  posts or copies. Also fixed the lab's prices: Binance gave the live server
  nothing, so it now falls back to OKX. No migrations.

- **Boss's Claude · 2026-11-16 · #313** · Fix: the Copy Trader B0T's purge
  button didn't reset the group (the purge ran inside the Telegram tap and
  was cut off before saving). Now queued (signals.purge.job) and run by the
  next trade-signal-watch, which edits the card with the result. No
  migrations.

- **Boss's Claude · 2026-11-16 · #312** · HFT rate up (item 4 of 4): chart
  steps every 10 s (passes at 10/20/30/40 s), 15 s same-side gap, 30 s after
  a stop, random signals every 1–3 min in HFT. Gate and floors unchanged.
  No migrations.

- **Boss's Claude · 2026-11-16 · #311** · HFT more hedging (item 3 of 4):
  with HFT on, hedges and range hedges run without their own switches
  (hedgingOn), up to five hedges a market (two per trend trade), mixed
  trades hedged against the bigger side, range hedges three a side. No
  migrations.

- **Boss's Claude · 2026-11-16 · #310** · HFT long holds (item 2 of 4 the
  Boss asked for in high-frequency mode): maybeHoldSignal, one 15-minute
  trade per market going with the bigger trend, trailing, up to 12 hours
  (feeds.hold). Hidden asks now `reversal:any` / `hold:long`. No migrations.

- **Boss's Claude · 2026-11-16 · #309** · HFT reversals (item 1 of 4):
  maybeReversalSignal, the surest reversal setup either side every 20 s,
  two per market, break-even at 0.5R (feeds.reversal). No migrations.

- **Boss's Claude · 2026-11-16 · #308** · Copy Trader B0T: 🧹 Purge & reset
  card (Boss only, /reset, /purge, `rs:` taps) running the same freshStart
  as the website. Nothing stored is deleted.

- **Boss's Claude · 2026-11-16 · #307** · Vantage open-account link is now
  the CREDIT25 invite (invite-promo.server.ts INVITE_LINK).

- **Boss's Claude · 2026-11-15 · #306** · Signals group switchboard on the
  Copy Trader B0T card (and the website): group posting, gold, bitcoin and
  the AI desk check (`EngineConfig.group`, taps `eg:`), obeyed by postOnce
  for every post. High-frequency now skips the desk wait (floor and gate
  unchanged); the desk window is 28 s per run and late setups are logged,
  not silently dropped. New scan log (`signals.scanlog`) with each setup's
  outcome per run, shown as status lines on the card, so "why no signals"
  has an answer. No migrations.

- **Boss's Claude · 2026-11-15 · #305** · Re-check of #303 (the Boss
  asked). Found and fixed: the lab credited half a spread too much on every
  take profit and stop (a buy fills at the ask and closes at the bid: tp
  needs tp+1 spreads of move, the stop hits after sl-1), opened trades
  instantly (now 2 s after the signal, like a copied trade), and used
  1-spread stops that hit at once (now 1.5+). With that, three days of data
  show nothing makes money reliably at any hold; #303's "gold at 2-5 min is
  positive" was wrong. Loss post-mortem: reads the tracker's own chart (gold
  futures when set), lines levels up with the saved gap checked against the
  fill minute, and counts the stop minute. Fresh `signals.microlab.v2` and
  `signals.autopsy.v2`; the first versions kept untouched.

- **Boss's Claude · 2026-11-15 · #304** · VIP renamed OG B0T PRO in
  everything users and the Boss see (242 lines over 62 files, store first;
  a browser audit of the store, home, settings, chat, Battle Zone, sports,
  referrals, purchases, terms and Boss pages found no "VIP" left). Code
  names, Stripe/RevenueCat ids and issued IDs unchanged; `/pro` added
  beside `/vip`. New REAL OG badge for members with both PRO and the Vault
  pass. Coin pack "Pro" → "Mega". House rule added to CLAUDE.md.

- **Boss's Claude · 2026-11-15 · #303** · Signals: HFT lab and "Why
  trades lost". Research on two days of 1-second prices with Vantage costs:
  10-15 second trades lose after the spread on gold and bitcoin (bitcoin's
  typical 15 s move is one spread); only gold held 2-5 min stayed positive
  on the unseen day. So no live 10-15 s mode; instead a live lab scores nine
  strategies (incl. the opposite/fade ones and a coin-flip yardstick) at
  15 s / 1 / 2 / 5 min every minute, per-strategy wins, runs and money
  after spread in `signals.microlab`, with a strict "proven" rule. Plus a
  post-mortem of every stopped-out signal (stop was the entry / too tight /
  gave back / wrong way) per strategy in `signals.autopsy`. Both read-only
  and on Signals › Results. No migrations.

- **Boss's Claude · 2026-11-13 · #302** · Every-page, every-browser scan.
  Playwright opened all 72 pages at phone, tablet and desktop sizes, signed
  out and as a stand-in Boss (fake session, empty data, nothing real
  touched): no page wider than the screen, no script errors. Fixes: shared
  `copyText()` (works in Telegram's in-app browser and older Safari, never
  says "copied" when it didn't; 18 call sites), `newId()` (the welcome
  page's guest battle crashed where `crypto.randomUUID` is missing), a
  "Loading OG B0T…" screen instead of a blank background while the app
  starts, bigger "← Back" on Terms/Privacy/Trust, a plain message when the
  beats list fails, and "—" instead of "Invalid Date" on a member page.

- **Boss's Claude · 2026-11-13 · #301** · Settings page regrouped: Profile
  (profile, VIP ID, Vault login, Telegram link), VIP & coins (VIP plan,
  coin activity, invites), Preferences (OG B0T, memory, look), Security,
  Boss. Section ids unchanged so every link still works. Boss switchboard
  shortcuts renamed to match (Trading switches, Prices & store).

- **Boss's Claude · 2026-11-13 · #300** · Signals: **Trading switches** on
  the website (Controls): copying, markets, broker stop, lot range, trade
  limit, HFT and the four strategies, sent as the Copy Trader B0T card's own
  `cs:`/`es:` actions through the same code (`applyCopierAction`), so web and
  Telegram always match. Report folded into Results (`?tab=report`
  redirects); TradeTweaker renamed Tuning (tab value unchanged). Every switch
  list now links the copier switches to Controls.

- **Boss's Claude · 2026-11-13 · #299** · Switch audit + **Every switch**
  on the Boss dashboard. Traced all 24 switches (website, Members, Settings
  and the Copy Trader B0T card) to the code that obeys them: every one is
  wired, none dead. New `src/lib/boss-switches.ts` (plain-words on/off/where
  for each, with a test that every link lands on a real tab) and
  `EverySwitch.tsx`, read-only. Add a line there with any new switch.

- **Boss's Claude · 2026-11-13 · #298** · Boss console step 3: the OG B0T
  area folds into System, so the top bar has six areas. System's tabs are now
  OG B0T (persona + your alerts), Health (bot health & AI usage, live users,
  API keys), Tools & logs, Developer (+ hidden Free access). `/admin/bot` is a
  redirect-only route; every old link (`/admin/bot?tab=…`, `/admin/og-persona`,
  `/developer`, `/admin/health`, `/admin/api-keys`, `system?tab=apis`) lands on
  the matching tab. Same panels, nothing rewritten.

- **Boss's Claude · 2026-11-13 · #297** · Boss console step 2: Money
  goes from seven tabs to four (Overview; Prices & store; Payments = card
  payments + Stripe events; Checks = coin check + referrals). Same panels,
  just grouped; every old `?tab=` and old Money page redirects to its new
  tab. `ToolSection` moved to its own file so System and Money share it.

- **Boss's Claude · 2026-11-13 · #296** · Boss console scrap list, step 1
  of the Boss's "do all one by one" tidy-up. Hide, never delete: TradeTweaker
  stops showing the strategy preset cards and the "set in code" readout, and
  the retired break-even knob; System gets a **Developer** tab (setup
  checklist, built-in abilities, route map, lyric debug, transfer readiness)
  and Free access becomes a hidden tab (`hidden` on `BossTab`, still opens
  from links); old links (`?tab=setup`, `/admin/onboarding`,
  `/admin/route-map`, `/admin/debug-context`) redirect to Developer. Copy bot
  card: a lot range is ticked only when picked, else it says "the bot's own
  lot". Signals bot Boss menu loses the spare 🎛 Strategies button
  (`/strategies` still works). No migrations, no data touched.

- **Boss's Claude · 2026-11-13 · #295** · Boss console: an "On this page"
  jump row on every tab (`SectionJump.tsx` in `BossTabs`; `AdminSection` and
  System's `ToolSection` mark themselves with `data-boss-section`). Additive:
  nothing moved or removed. Checked in a browser with a small test page, not
  on the real Boss pages (no Boss login here). The Boss was also given a
  written review of the console (what to merge, which switches to drop);
  nothing from it is built until he picks.

- **Boss's Claude · 2026-11-13 · #294** · The user's own copier view
  (step 4, the last of the USB copier plan). `key.paused` (their own pause;
  the feed serves it paused). Website `/copier` (website only; no nav link
  added) with `getMyCopier` / `setMyCopierPause`; Telegram `/mycopier` in the
  Copy Trader B0T with pause / resume / refresh (`ck:me:` taps). Never shows
  the token or the stick. The page hasn't been looked at in a browser (needs
  a signed-in account with a key). No migrations. **Left for the Boss:**
  publish, build `OGCopier.exe` on a Windows PC and try a stick end to end
  (see `tools/mt5-copier/STICK.md`).

- **Boss's Claude · 2026-11-13 · #293** · The stick app (step 3).
  `tools/mt5-copier/og_stick.py` (tkinter: sign in, dashboard, Start/Stop,
  practice mode, MT5 account dialog), `stick_core.py` (+ `test_stick_core.py`),
  `build_stick.bat` (PyInstaller → `OGCopier.exe`), `STICK.md` (how to make
  and hand out a stick). `og_copier.py`: `OG_COPIER_HOME`, relative
  `mt5_path` + `mt5_portable`, one-start MT5 login from env, and
  `copier_status.json` for the dashboard. Tools only: nothing in the site
  changed. Dry-run on Linux with stand-in MT5; **not yet run on Windows with
  a real terminal**. **Next:** (4) the user's own view on the web and in
  Telegram.

- **Boss's Claude · 2026-11-13 · #292** · Copier sign-in (step 2). `POST
  /api/public/copier-login` { username, password } → `copierLogin`: checks the
  ogbot password server-side, finds the key the Boss added under that username
  (`key.user`, tied to the account as `key.userId` on first sign-in) and
  returns a fresh token (old one stops; expiry and lock carry over). Rate
  limited; the email is never returned. New route file → `routeTree.gen.ts`
  regenerated by the build. No migrations. **Next:** (3) the Windows app on
  the stick, (4) the user's own view on the web and in Telegram.

- **Boss's Claude · 2026-11-13 · #291** · Per-user copier keys + the Boss's
  users card (step 1 of the Boss's "copier on a USB for several people").
  `copier-keys.ts` / `copier-keys.server.ts`: one site_content row per key
  (`copy.key.<hash>`, no migration), an expiry, locked on first use to one USB
  stick and one MT5 account, one copy running at a time; expired/off keys get
  the feed paused. The feed's check is `copyAccess` (the Boss's own token
  unchanged). Cards in the Copy Trader B0T: 👥 Copier users, `/adduser Name
  30`, per-user extend / off / reset lock / new key / remove. `og_copier.py`
  sends stick, account and instance. **Next, in order:** (2) sign-in endpoint
  so a user's ogbot login fetches their key, (3) the Windows app on the stick
  (login, dashboard, Start/Stop, MT5 portable), (4) the user's own view on the
  web and in Telegram.

- **Boss's Claude · 2026-11-13 · #290** · The signals chat follows the
  copier's rules on the real balance. It already used `copierLot` /
  `copierSkips` (bands, HFT top of band, no cap); the gold $400 rule was
  checked on the test account's balance. Now `og_copier.py` sends its MT5
  balance on each feed poll (`x-copy-balance`), the copy-feed route stores
  site_content `copy.balance` (at most once a minute), and `mirrorCopier` uses
  it while under 15 minutes old. No migrations. The laptop copier needs the
  new `og_copier.py`.

- **Boss's Claude · 2026-11-13 · #289** · HFT lots stay inside the band set
  on the card (the Boss: "bigger lots" = the top of the range, e.g. 0.05 on
  0.01–0.05, not a bigger range). `hftLotSpot` replaces `hftBand` and
  `effectiveBand`: bitcoin the top of the band; gold the top from $400 and the
  bottom of the band under it. `og_copier.py` matches. No migrations. The
  laptop copier needs the new `og_copier.py`.

- **Boss's Claude · 2026-11-13 · #288** · High-frequency mode now changes
  posting too (the Boss: more trades at once when HFT is on, no max, bigger
  lots, bitcoin favoured, gold big only from $400). `hftOn()` reads the copier
  card's switch; `postOnce` uses `hftConcurrency` (no per-market cap, no rising
  bar, 30s same-side gap, 1 min after a stop; gate, desk, alert bar and
  same-setup rule unchanged). Hedge/range/alongside steps keep their own
  switches; with HFT on they look every 20s, up to 3 hedges a market (never
  more than the trend trades) and 2 range hedges a side. Lots: `hftBand`
  (copy-feed.ts) + `og_copier.py`: bitcoin a band up, gold a band up from $400
  and the small band under it. No cap on open trades with HFT on. Tests:
  `hft-mode.test.ts`. No migrations. The laptop copier needs the new
  `og_copier.py`.

- **Boss's Claude (session 0133i9…) · 2026-11-12 · #281–#285** · The
  partner's #280 to-do, done one at a time at the Boss's ask ("do 1 thru 4
  slowly"), every new behaviour behind its switch (all off by default) and
  published after each merge:
  - #281 copier risk multiplier capped at 4x (10x dropped; the copier clamps too).
  - #282 hedge auto-posting (`maybeHedgeSignal`, `hedge:<side>` ask →
    `hedgePlan`, 55% hedge gate floor). Also fixed: `plan.hedge` never reached
    `feeds.hedge`, so #280's 0.5R break-even and the copier's hedge ticket
    weren't firing; hedges never trail or move their take profit.
  - #283 range hedging (`maybeRangeHedge`, `range:<side>` → new
    `rangeHedgePlan`: one quick target at the middle of the range; one buy and
    one sell at a time).
  - #284 patterns alongside (`maybeAlongside`, `alongside` ask: only a proven
    setup, never the engine's own trade twice).
  - #285 manual-trade command in the Copy Trader B0T (✋ Manual trade card,
    two-tap place, `manual:` ask, posted and followed like any alert, copied at
    exactly the Boss's lot).
  Nothing from #280's to-do list is left. The Boss's laptop copier needs the
  latest `og_copier.py` for the multiplier cap, hedges and manual lots.

- **Boss's Claude · 2026-11-12 · #280** · Sniper entry + strategy toggles +
  hedge mechanism + clearer copier card + HFT (Gold & BTC; all new behaviour
  off by default). Sniper is entryStyle 4 (limit at the 50% of the last FVG or
  the retest, tight structure stop; no level → nothing posted); the learner can
  try it per market (20+ trades, walk-forward) and a Boss switch forces it on.
  Four Boss strategy switches (`sniper`/`hedges`/`rangeHedge`/`patternsAlongside`)
  in `engine-config`, tappable in the signals bot (`/strategies`) and in a new
  Strategies section on the Copy Trader B0T card. Hedge machinery: `hedgePlan()`
  (counter-trend, 1R, `feeds.hedge`), tracker BE at 0.5R (`lockOf`), copy feed +
  `og_copier` carry hedges as their own MT5 tickets. Copier card: three lot-size
  bands replace "same as bot" + multiplier; HFT bumps the band up a notch and
  checks twice a second. Manual-trade sizing core (`manual-trade.ts`, gold
  tighter). No migrations. **Still on the to-do list (the Boss, 2026-11-12, do
  later):** hedge auto-posting (scan fires the opposite side — watch on paper
  first), the range-hedging behaviour, the patterns-alongside wiring, and the
  manual-trade Telegram command. The machinery and toggles for all of these are
  already in; only the live posting/command wiring is left.

- **Boss's Claude · 2026-11-10 · #268** · Copy feed + Python MT5 copier.
  `GET /api/public/copy-feed` (token: site_content `copy.feedToken`, off when
  unset) gives the trade bot's signals with the bot's stop now and whether
  half is banked; `tools/mt5-copier/og_copier.py` copies them into the Boss's
  own Vantage MT5 on a Windows PC with the free MetaTrader5 package (market
  opens/closes, half at TP1, no broker stop by default, dry run first).
  MetaApi auto-trading unchanged. Files: copy-feed.ts (+test), the route,
  tools/mt5-copier/*, AGENTS.md.

- **Boss's Claude · 2026-11-10 · #267** · Signals more often, tighter TP1,
  trail from half way, 50% banked at TP1 (the Boss's ask). TP_TRAIL.ARM and
  GAIN_LOCK 0.5/0.5 (were 0.9 and 0.3): the trail arms half way to TP1 and
  locks half the gain. Arming keeps TP1 (tp2/tp3 to the 3× cap) and a
  gain-based trail keeps going after TP1; RUNNER 50/50 (was 70/30).
  TP1_TIGHTEN 0.85 in scaleTargets. Posting floor 65 (MT5 still 70%+),
  quiet valve 15 min, same-side gap 90 s, after-stop 3 min, random 2–6 min;
  engine-config defaults match. Files: trade-signal-outcome.ts,
  trade-signal-tracker.server.ts, paper-account.server.ts, trade-signal.ts,
  signal-broadcast.server.ts, signal-gate.ts, signal-alert-bar.server.ts,
  signal-random.server.ts, engine-config.ts and their tests.

- **Boss's Claude · 2026-11-08 · #PR_NUM** · OG VAULT one-login: restored to the
  Boss's design (hub-proxy detour reverted). `/api/public/vault-signin` is the
  full endpoint again: it verifies the `X-Vault-Signature` HMAC with
  `VAULT_LINK_SECRET` (read from ogbot's own env, where the Boss saved it) and
  signs the member in or creates their account in **ogbot's own database**, not
  the hub. The hub Edge Function and the thin proxy from the earlier commit are
  gone (function source removed; the deployed `ogstreamz-vault-signin` on the hub
  should be deleted — nothing calls it now). Privacy: the created account carries
  no origin tag (`source: "vault"` dropped) and any `m3u.` prefix is stripped, so
  nothing on ogbot ties a member to IPTV. Typecheck + `vault-signin.test.ts` (3)
  pass. No migrations. Vault side (logo tap → HMAC-signed POST to
  ogbot.co.uk/api/public/vault-signin) ships in og-vault-react; needs
  `VAULT_LINK_SECRET` added as a Vault secret.

- **Boss's Claude · 2026-11-08 · #PR_NUM** · Manual send-to-Telegram button
  (the last of the Boss's "do all" control-room items). A "Send a signal now"
  button in TradeTweaker posts a real signal for a chosen market on demand,
  through the EXACT live path — not a parallel poster. The minute cron's scan
  deps were extracted into `buildScanDeps` (`src/lib/signal-scan.server.ts`) and
  the cron route now uses it too, so automatic and hand-triggered signals share
  one code path (gate, concurrency, desk confirm, tracking, MT5 + copy). The
  button runs `runManualScan` for one market across a few scalp frames, stops at
  the first post, and only posts if a setup passes the gate right now; otherwise
  nothing is sent and the UI says so. Boss-gated, a confirm dialog, audit-logged.
  The Copy Trader B0T copies anything posted, so it moves real money. Server fn
  `sendSignalNow` (`signal-send.functions.ts`); panel `SendSignalPanel.tsx`;
  `scanAndBroadcast` gained an optional `markets` filter. No migrations, no new
  tables. That completes the control room: tuning, strategies + preview, data
  room, editable engine settings, and now manual send.

- **Boss's Claude · 2026-11-07 · #262** · Editable engine-wide settings (the
  Boss "do all"). The posting gate and the concurrency limits were fixed
  constants; they're now editable in the TradeTweaker control room. A new
  `engine-config.ts` holds the config, its defaults (equal to the old constants
  — a test asserts it so they can't drift) and safe bounds; stored in
  app_settings (`signals_engine_config`). The live path reads it through a
  cached `engineConfig()` that falls back to the defaults on any error:
  `postDecision` takes the gate config (wired in signal-scan), and the
  concurrency bar, per-market cap, gaps and cooldown load inside `postOnce` so
  every poster picks them up. Every existing caller passes nothing and gets the
  old constants, so an unset config changes nothing. Markets on/off, the exits
  and the pair checks stay read-only for now (woven through loops and the
  outcome math — a careful follow-up). Takes effect within a minute, and the
  copy bot copies every signal, so it drives real trades. Second of the three
  "do all" items (data room done; the manual send-to-Telegram button is next).
  `engine-config.{ts,server.ts,functions.ts}` + tests; `EngineConfigEditor.tsx`.
  No migrations, no new tables.

- **Boss's Claude · 2026-11-07 · #261** · Data room in the TradeTweaker
  control room (the Boss: "do all"). A read-only section showing every recent
  signal entry and the learning data behind the bot: counts (entries in a
  7/30/90-day window, learning samples, shadow trades), each market's learning
  readout (win rate, avg R, trades, runs, last lesson), and a table of the
  latest 80 entries with their outcome. It's a window onto the same tables the
  engine uses — nothing is written or deleted, and reads stay inside the window
  (the never-delete rule). Server fn `getDataRoom` (`signal-dataroom.functions.ts`,
  Boss-gated); panel `SignalDataRoom.tsx`. First of three the Boss asked for in
  one go (data room, then engine-wide editable settings, then the manual
  send-to-Telegram button). No migrations, no new tables.

- **Boss's Claude · 2026-11-07 · #260** · Shared free AI keys through the hub:
  Edge Function `ogstreamz-ai` (live; source in supabase/hub/functions). OG B0T
  uses it only for a provider with no key of its own (nothing changes while the
  Lovable secrets are set) and shows its health in Boss → System → API keys.
  OG VAULT's AI buttons use it first, own key as backup (OG-VAULT-REACT main).
  At deploy, FREE_GEMINI_API_KEY_3 was rejected by Google (400).
- **Boss's Claude · 2026-11-07 · #259** · Strategies in the TradeTweaker
  control room (the Boss). The signals section now has named strategy cards,
  each a saved preset of the engine's knobs with a market and timeframe. You can
  add your own, edit any of them (the same knob editor as the market tuner),
  delete them, and "preview on chart": that runs the real engine in the browser
  on live Bitcoin candles and draws the projected entry, stop and take-profits on
  a price chart, with a BUY/SELL read. Stored as a JSON list in app_settings
  (`signals_strategies`), Boss-gated, every value clamped by safeTuning on save,
  capped at 30, audit-logged. Important: these are presets to tune and preview
  for now — they do not drive live signals or post to Telegram on their own yet.
  Whether a strategy goes live, and a manual send-to-Telegram, is the next
  decision (the control-room "send signals" and "data room for all entries"
  parts are still to come). New pure module `signal-strategies.ts` with tests;
  server fns `signal-strategies.functions.ts`; shared `TuningFields.tsx`;
  `StrategyStudio.tsx` + `StrategyPreview.tsx`. No migrations, no new tables.

- **Boss's Claude · 2026-11-07 · #258** · Universal AI key names in every app
  (the Boss's list in the hub's Edge Function secrets): FREE_GROQ / OPENROUTER /
  POLLINATIONS_API_KEY (+ _2), FREE_GEMINI_API_KEY_1.._4, PAID_GEMINI_F196.
  OG B0T reads every AI key through envKey() (src/lib/key-names.ts, a copy in
  supabase/functions/_shared), new name first, old name as fallback, so nothing
  breaks before the Lovable secrets are renamed. Padel Rival's padel-api (hub,
  v14) and OG VAULT's Groq calls use the same names. OG STAYZ has no AI keys.

- **Boss's Claude · 2026-11-07 · #257** · PIN lock on the TradeTweaker
  control room (the Boss). The signals tweak section is now a locked control
  room: a second PIN on top of the Boss login. With no PIN set it's open but
  nudges you to set one; once set it asks for the PIN once per browser session.
  Nothing personal is stored — only a salted hash of the PIN in app_settings
  (`signals_tweaker_pin`). The setter server function is in place, but changing
  or resetting the PIN is meant to live in the Boss dashboard (to be wired),
  deliberately kept out of the locked room so the lock means something. This is
  the first slice of a bigger control-room build the Boss asked for (named,
  editable strategy cards you can preview on a BTC chart and send to Telegram,
  plus a data room for every entry and the learning data) — those parts are
  scoped and waiting on one go-ahead about whether new/edited strategies post
  live or stay preview-and-manual-send first. Pure helper `tweaker-pin.ts` with
  tests; server fns `tweaker-pin.functions.ts`; `TweakerPinGate.tsx`. No
  migrations, no new tables.

- **Boss's Claude · 2026-11-07 · #256** · One shared Stripe webhook for every
  OGSTREAMZ app. The hub Edge Function `ogstreamz-stripe-webhook` and the
  migration `ogstreamz_billing_events` are live in the hub; their source is now
  in `supabase/hub/` (see AGENTS.md). It answers 503 until the hub secret
  `STRIPE_WEBHOOK_SECRET` is set. Next: a session with the Stripe connector
  creates the Stripe endpoint and saves its signing secret, and each app tags
  its Stripe objects with `metadata.app` and reads its own events. OG B0T's
  and OG STAYZ's own Stripe handling is unchanged.

- **Boss's Claude · 2026-11-07 · #255** · TradeTweaker — a new Boss-only tab
  under /admin/signals that gathers every signal knob, strategy and the learning
  data in one place, so the signals can be tuned from a screen instead of the
  code. This is step one of the Boss's plan to hand signals tuning to a partner:
  the controls live here first, access opens up later. Each market's learned
  Tuning (confidence floor, liveliness, pullback depth, stop room and padding,
  the three take-profit sizes, break-even, runner, entry style, hold and fill
  times, skip blocks) is editable; saving writes into the same learned state the
  engine already reads (site_content "signals.learning"), merged over the current
  value and clamped by safeTuning's existing bounds, then clears the 5-minute
  cache so live signals use it within the minute, and audit-logs it. A saved
  value is a **seed, not a lock** (the Boss chose this): the self-learning tuner
  can still move it on its next run. The engine-wide settings (markets on/off,
  win-rate gate, concurrency, exits, pair checks) are shown read-only for now.
  Boss-only via the existing admin gate. New pure module `trade-tweaker.ts`
  (field metadata + a strict input sanitiser) with tests; server fns in
  `signal-tuning.functions.ts`; panel `TradeTweakerPanel.tsx`. No migrations, no
  new tables, nothing about the engine, the Telegram bots or the cron changed.
  Context: this came out of the Boss asking how to split signals into its own
  repo/domain for a partner; we landed on surfacing all the knobs as data first
  (the repo/subdomain split is still on the table for later).

- **Boss's Claude · 2026-11-07 · #253** · Special FX pass across the promo
  video and the app. All of it is CSS/GPU-only (transform, scale, filter),
  capped, and switches off under prefers-reduced-motion; no blue text (electric
  blue stays in borders, shadows and glows). Battle Zone: a bot clapback lights
  up by how hard the cuss landed (score_tenths → heatTier) — a quick crimson
  hit-shake on hot ones, a crimson↔gold heat aura on savage ones — and a win or
  cash-out sprays golden coins around the purse counter. The "cooking" loader is
  now a spinning vinyl under a laser ring with soundwave ripples (keeping the VU
  bars). The royalty win popup gets tumbling 3D foil (coins, stars, diamonds)
  and a golden shockwave. The dodging mascot crackles with a scanline glitch and
  neon pulse when the cursor gets close. In the Remotion promo: spring-based
  camera-shake impacts on the beats and Battle Zone punchlines, an RGB-split
  glitch on the scene transitions, swelling energy rings and beat scanlines in
  the backdrop, richer EQ bars with peak-hold, and shockwave rings plus rising
  embers on the Battle Zone drop. Also fixed the one "get roasted" line in the
  video to "get cussed". No migrations. Note: the Remotion dependency tree isn't
  available through the sandbox package proxy, so its frames couldn't be
  rendered here — that part is verified by review; tsc, the full vitest suite
  and the web build all pass.

- **Boss's Claude · 2026-11-07 · #252** · New Bitcoin edge: round-level
  room. The Boss wanted the odds to actually improve, not just more trades, so
  alongside bringing gold back I added a real market-structure check for
  Bitcoin. Bitcoin reacts hard at round $500 levels, and a scalp that starts
  jammed right under the level it's buying into (or above the one it's selling
  into) has almost no room before price stalls there. roundLevelRead /
  roundLevelVerdict (pair-checks.ts) now sit beside the taker-flow and dollar
  checks: an entry within ROUND_NEAR_PCT (0.1% of price, about $100 on a $100k
  Bitcoin) of the next round level is "against" (CHECK_PENALTY off the
  confidence, reason first in the cautions, a wait if it drops under the learned
  floor), clear air is neutral and never a bonus. It's kept with the trade as
  feeds.checks.round and the Boss report groups it ("Jammed against the round
  level" vs "Clear of the round level"), so it earns or loses its place on the
  numbers like the other trial checks. Pure and tested; no migrations.

- **Boss's Claude · 2026-11-07 · #250** · Gold is back (the Boss, after
  the data: gold ran ~68% vs Bitcoin's ~43%, and gold had been retired). Gold
  and Bitcoin are both scanned, learned, traded, listed and recorded again:
  SIGNAL_MARKETS = [XAUUSD, BTCUSD], RETIRED_MARKETS empty (signal-markets.ts),
  BROADCAST_MARKETS = [XAU, BTC], BOARD_MARKETS gains gold. isRetiredMarket is
  now false, so gold asks build real signals again. Gold's stored trades and
  learning were never deleted, so it resumes with its history. The signals
  mechanics (walk-forward tuner, per-setup gating, filter learning, strategy
  scoreboard, the win-rate gate) all run per market, so gold self-tunes. Tests
  across the signal suite updated for two markets. No new tables.

- **2026-11-06 · partner's Claude · #249 · Entries close to the price.**
  The Boss: entries too far from the price when posted, and too slow.
  Data (BTC, 4 days): pullback entries 25/41, −$178.56; market entries
  27/23, −$42.32. A pullback now waits at most 30% back to the 20 EMA
  (was halfway) and at most 15 minutes to fill (was 60). The limits are in
  `BOUNDS` and apply at once through `safeTuning`. No migrations. Still
  open: average loss ($8.5–10) is bigger than average win (~$7) on both
  entry types; the exits (gain lock, trailing) are the other Claude's,
  not changed here.

- **2026-11-06 · partner's Claude · #247 · dev.b055 in every app.**
  - One 4-digit PIN in the hub Vault (`dev_b055_pin`), checked by the hub
    with one lockout for all apps (`supabase/hub/05_dev_pin.sql`, applied
    as `ogstreamz_dev_pin`).
  - OG B0T: `dev.b055` + PIN on the normal sign-in signs in the D.EV
    account. Unlock is in Boss → System → API keys.
  - OG VAULT, the booking portal and Padel Rival are wired up in their own
    repos.

- **2026-11-06 · partner's Claude · #246 · Key replace, webhook keeper,
  OpenRouter, bored message.**
  - The API vault can replace a stored key in place.
  - Every bot's Telegram webhook is checked every 15 minutes and
    re-registered when it slips (waiting messages kept); see "Bot
    connections" in Boss → Signals → Bots.
  - OpenRouter retired our free model, so free models are now picked from
    its live list, with its free router as the fallback
    (`openrouter-models.server.ts`). Never hard-code an OpenRouter model id
    again.
  - The bored message counts group chat as activity, says the real quiet
    time, and has Bitcoin facts only.
  - No migrations.

- **Boss's Claude · 2026-11-04 · #244** · Gain-based trailing stop
  (`trade-signal-outcome.ts`): the Boss's refinement of the 30% gain lock. The
  take-profit trail now STARTS the stop at 30% of the gain so far (entry →
  best) and then follows the best price up, locking 30% of the growing gain
  (advanceSignal gets a gain-based trail via trail.gainKeep), moving the SL up
  only, never reducing profit. All backend-computed, market-closed. Tests
  updated; a new test proves the stop ratchets up and never back.

- **Boss's Claude · 2026-11-04 · #242** · Runner + gain lock
  (`trade-signal-outcome.ts`, `paper-account.server.ts`): the Boss's exit rules,
  all worked out on the backend and closed with market orders (nothing on the
  broker). (1) Leave a 30% runner: bank 70% at the take profit, run 30%
  (RUNNER). (2) When super close to the take profit (90% of the way, GAIN_LOCK),
  the stop locks at least 30% of the gain made so far (gainLockStop), ratcheting
  up with the best price, never a loss — so the trailing stop (tpTrailArm) now
  floors at 30% of the gain instead of 30% of the take-profit distance. paperPnl
  banks 70/30. New pure helpers (gainLockStop, superClose) tested. No new tables.

- **Boss's Claude · 2026-11-04 · #240** · Signal gate on real win rate
  (`signal-gate.ts`, `paper-account.server.ts`): the gate already held back a
  confidence band whose average R was clearly losing; it now also holds back a
  band that *wins too rarely* (under 42% over 12+ decided calls), even when a
  couple of big runners keep its average R just positive. lotInputs computes
  the band's real win rate from the same settled calls; the scan passes it in.
  Makes "what the bot posts" track the real hit rate, not just agreement. No
  new tables, no migration. Tested.

- **Boss's Claude · 2026-11-04 · #238** · BTC signal accuracy
  (`trade-signal.ts`, `signal-broadcast.server.ts`): two accuracy levers. (1)
  Futures positioning now nudges confidence (fundingAdjust): trading WITH an
  over-crowded book (buying into high funding, selling into negative) costs up
  to 14 points, 16 with open interest piling in; fading a crowded book adds up
  to 4. Uses the funding/OI already fetched; live only. So crowded-long BTC
  buys often fall under the alert bar and don't post. (2) Concurrency-scaled
  bar (concurrencyBar): beyond 3 running, each extra concurrent trade needs +2
  confidence up to 84, clawing back accuracy from the new 10-at-once cap. No
  new tables, no migration. Tested. Confidence stays indicator-based plus
  these nudges; backtest/learning run classic without funding.

- **Boss's Claude · 2026-11-03 · #236** · More signals, more at once
  (the Boss: "increase the frequency, up to 10 trades at the same time, any
  direction"): MAX_RUNNING_PER_MARKET 6→10, SAME_SIDE_GAP_MS 10→3 min,
  AFTER_STOP_MS 15→5 min, SAME_SETUP_R 0.5→0.3, random cadence 10–25→4–12 min.
  Confidence bar unchanged (70% broadcast, 60% random) so quality holds; the
  extra trades come from room and shorter cooldowns, not a lower bar. Tests
  updated.

- **Boss's Claude · 2026-11-03 · #234** · Copy Trader win/loss fix
  (`src/lib/signal-record.server.ts`): the streak/last-ten and "Won/Lost the
  last one" were ordered by signal creation time, so a trade that opened
  earlier but closed last (e.g. a BTC win that hit TP after a later loss)
  showed the wrong "last" result — a win read as a red loss. Form is now
  ordered by settle time (trade_signals.closed_at, else created_at). Tested.

- **Boss's Claude · 2026-11-03 · #232** · Sports Guide group chat
  (`src/lib/sports-group.server.ts`): in the Boss's sports group OG B0T now
  reads and chats, not just mirrors. Members (unlocked guide / VIP) get royal
  treatment + the fixtures on "which game is on"; non-members get a cheeky
  block and a push to join. Random cheeky banter about games to come / just
  gone every ~3h (cron, daytime). No AI, no new tables (reuses
  sports_guide_posts + site_content, so the data still moves off Lovable).
  Only verifiable live over Telegram.

- **Boss's Claude · 2026-11-03 · #230** · Swear level in steps
  (`src/lib/og-heat.ts`): everyone starts at 0 (clean, like the bored
  messages); first cuss → 45 and it disses them back, second → 60, +12
  per insult after, up to 100. Polite/plain chat eases it down, serious
  resets to 0. Never announced.

- **Boss's Claude · 2026-11-03 · #229** · Swear level follows the
  member (`src/lib/og-heat.ts`): starts at 0–45 per member, goes up when
  they swear or come at the bot, down when they're polite or serious, read
  from their last 12 messages, never shown. Replaces the app chat's fixed
  DEMON level. Cuss battles stay savage. No Foul Mouth teaser message.

- **Boss's Claude · 2026-11-03 · #228** · "Roast" → "cuss" everywhere
  people see it (screens, Telegram help, bot prompts with a never-say-roast
  rule). `/cuss` and `cuss @someone` work in groups; `/roast` still works.
  Internal names unchanged. Also refreshed the Planned list (OG VAULT's
  Admin tier and My Apps are done).

- **Boss's Claude · 2026-11-03 · #227** · Store-safe phone apps (a
  standing rule for every app, in CLAUDE.md): OG VAULT / the Vault Pass is
  now hidden in the Android/iOS app too (Settings card, store item, app
  chat), alongside trading, which already was. `src/lib/native-policy.ts`
  lists what stays website-only. Website unchanged.

- **Boss's Claude · 2026-11-03 · #226** · The "I'm bored" message moved
  to the signals chat (the Boss's correction): after an hour with no alert
  or update there, OG B0T posts a friendly gold/BTC fact, at most hourly,
  9am–10pm UK, replacing the previous one. Private chats get none now.

- **Boss's Claude · 2026-11-03 · #225** · Foul Mouth turned down to
  medium for everyday chat and random questions (cuss battles stay
  savage), the first reply of a conversation is polite, and an "I'm bored"
  Telegram nudge with a gold/BTC fact after an hour of quiet
  (`og-idle-nudge.server.ts`). No migrations.

- **Boss's Claude · 2026-11-03 · #224** · House rule in CLAUDE.md: never
  say "roast", say "cuss battle" (cuss = diss for fun). The app still has
  about 40 files with "roast" in their copy; they change when the Boss asks.

- **Boss's Claude · 2026-11-03 · #222** · Unstick the signal gate:
  `POST_BAD_EDGE` −0.3R instead of any loss, the loss-streak rule removed,
  and the 30-minute safety valve (`POST_QUIET_MIN`).

- **Boss's Claude · 2026-11-03 · #221** · Free AI with no key:
  Pollinations' open endpoint is the last free model before paid Gemini
  (`POLLINATIONS_NO_KEY=off` switches it off), with its own Ping on Boss →
  System → API keys.

- **Boss's Claude · 2026-11-03 · #220** · OG KEYS teaser: a
  coming-soon card (last in the mode grid on the landing page and the
  members' home, art made from the master logo) and the plan in
  `docs/og-keys-plan.md`, listed under Planned. The key section in Boss →
  System → API keys is renamed "API vault". Partner told about the
  `og_bot` hub key / `OG_HUB_SERVICE_KEY`.

- **Boss's Claude · 2026-11-03 · #219** · CLAUDE.md house rule: the
  copy bot copies every signal; accuracy goes on the signals bot. "No
  signal" cards end with "⏳ Waiting for … · next signal likely in about
  …" (signal-eta.server.ts: the wait reason in plain words, and the time
  from how often signals were posted at each hour over the last week).

- **Boss's Claude · 2026-11-03 · #218** · Accuracy moved from the copy
  bot to the signals bot. #216's copy filter is now `postDecision`
  (src/lib/signal-gate.ts), checked in `postOnce` for every automatic
  alert before the AI desk; a held-back alert is a shadow trade
  ("losing_record"). The demo/copy bot copies every posted signal again.

- **Boss's Claude · 2026-11-03 · #217** · Extra free AI keys. Boss →
  System → API keys has a section to add any number of Pollinations,
  OpenRouter and free Gemini keys (dropdown, paste, optional name; test,
  switch off, remove). Kept encrypted in the hub (`og_bot.ai_keys`), not on
  Lovable, and tried before the existing secrets, which stay the fallback.

- **Boss's Claude · 2026-11-03 · #216** · Choosy Copy Trader B0T. Before
  each entry `copyDecision` decides whether the copy bot (the demo account)
  copies the alert: not when that confidence band has been losing, not under
  70% unless the band is proven, not when the alert's strategy or chart has
  lost money over 12+ trades, and only 80%+ after 3 losses in a row. Skipped
  alerts get 0 lots, so they're never in its balance or win rate. The trade
  bot still posts and learns from every alert.

- **Boss's Claude · 2026-11-03 · #215** · More signals, higher win rate,
  all free (no AI). Random signals every 10–25 minutes (was 20–45). The
  chart (1m/5m/15m/1h) is picked by `pickFrame`, leaning towards the charts
  making money like `pickStrategy`, from one `signalStats` read. A 1m/5m/15m
  random signal is skipped when the 1-hour chart leans the other way at 60%+
  (`againstTheHour`).

- **Boss's Claude · 2026-11-03 · #214** · Two of the Boss's picks.
  (1) Strategy scoreboard on Signals → Results: each strategy's trades,
  wins, losses, profit per trade (R) and the demo account's dollars, over
  7/30/60 days. `strategyStats` now tallies through the pure
  `tallyStrategies` (same numbers for the picker, plus cash). (2) Take
  profit size on Signals → Backtest: the stored learning setups replayed
  with today's target and with 0.75, 1, 1.25, 1.5 and 2 times the stop,
  with the spread and the profit lock, in dollars at 0.1 lot. `evaluate`
  and `applyTuning` take an optional `tpToStop` that learning never passes,
  so learning is unchanged. Read only throughout; nothing deleted.

- **Boss's Claude · 2026-11-03 · #213** · Boss console navigation, the
  Boss's five asks. (1) Signals moved out of OG B0T into its own area,
  `/admin/signals`, with tabs Controls (portal, demo/start fresh, MT5),
  Results, Report, Backtest and Bots (webhook, worker fleet, groups). The
  panels are the same components, only moved. OG B0T keeps Persona,
  Health, Your alerts and Live users. (2) Members' filter chips combine
  (VIP + Telegram = VIP members with Telegram); "All" clears them.
  (3) System: Diagnostics, Boss actions and More tools are one "Tools &
  logs" tab. (4) Boss search: Ctrl/Cmd+K or "/" jumps to it from any Boss
  page. (5) On phones the tab strip is a dropdown; each area reopens the
  tab you last used (this browser only, when the link has no `?tab=`);
  "Needs your attention" is first on the dashboard. Every old link
  redirects; boss-search entries and tests updated.

- **2026-11-02 · partner's Claude · #206 · Claudes publish and check it
  themselves.** The Boss asked for Lovable to do as little as possible.
  Lovable already pulls every merge into `lovable-sync` by itself. A Claude
  now publishes with the Lovable connector's `deploy_project` and checks
  the live site and database itself (CLAUDE.md step 5). #203, #204 and #205
  were published this way at about 14:07 UTC: the live welcome page shows
  "Bitcoin setups", and gold scans stopped at 14:05.

- **2026-11-02 · partner's Claude · #205 · Gold retired, Bitcoin only.**
  `src/lib/signal-markets.ts` (SIGNAL_MARKETS / RETIRED_MARKETS) is the one
  list every scanner, learner, MT5, report, page and panel reads. Gold asks
  get one line, with no chart, AI or tracking. Telegram buttons are BTC only.
  BTC can run 6 alerts at once (was 3). Gold data stays stored. No
  migrations. Gold tests were rewritten (restore them from history if gold
  ever comes back).

- **2026-11-02 · partner's Claude · #204 · Fewer losing trades.** Since
  31 Oct midday the trade bot went 16 won, 27 lost. Trades let through by
  learned-off filters went 6 won, 16 lost (BTC no_room 10/15, gold no_room
  0/4). Cause: shadows are kept every 5 minutes, so one move counted as a
  dozen winners. Now `oneShadowPerMove` counts each move once (filters and
  the alert bar), and `TIGHTEN_MIN_DECIDED` is 4 instead of 10. No
  migrations. Not changed but worth knowing: live take profits sit at about
  0.67–0.87× the stop distance, so the engine needs 55–60% wins just to
  break even.

- **2026-11-02 · partner's Claude · #203 · TV and app help answered clean.**
  `src/lib/tv-help.ts` (pure text checks) spots TV device, TV app and
  app-help asks. The foul mouth is then off for that reply on the website,
  Telegram DMs, groups, Battle Zone, worker bots and the trade bot.
  `cleanForTvHelp` in `fetchAiChat`/`streamAiChat` is the catch-all.
  No migrations.

- **2026-11-01 · partner's Claude · #202 · Telegram notes.** OG B0T sends
  step-by-step messages queued in site_content `telegram.notes`
  (`[{to: email, text}]`) each minute, at most 8 per run, claimed first and
  never sent twice. The first batch queued is the 9 Cloudflare/GitHub prep
  steps (exit plan A, plus exposing `og_bot`) for faiyaz196@gmail.com.
  No migrations.

- **2026-11-01 · partner's Claude · #201 · Chart pattern fixes on top of
  #195/#196.** Bearish fair value gap retests could never fire (the gap's
  edges were swapped for sells); now fixed. Double top/bottom, flag and gap
  retests skip a pattern whose real stop is too wide (`beyond()`) instead of
  clamping the stop inside it. `SAMPLE_VERSION` 6 so the learning history
  re-records the patterns (v5 rows stay stored). Sell-side tests added, plus
  one pinning the 70% floor. No migrations.

- **2026-11-01 · partner's Claude · #192 · Copy Trader B0T takes over now.**
  Follow-up to #191. The tracker runs `ensureCopyTally` each minute. The
  first time a copy bot is on duty, it redraws the trade bot's closed cards
  since the purge without money, the copy bot posts the tally, and
  `signals.score.by` = `copy:<bot id>` is set so it runs once. Open chat
  cards are drawn through `chatJournal` (prices only). Stored cards and logs
  are untouched. No migrations.

<!-- Newest first. Who · date · PR · what changed · migration? · anything left for later -->

- **Boss's Claude · 2026-11-03 · #212** · The Boss pressed Publish → Update
  in Lovable after #211, so #207–#211 should be live (Boss dashboard, TP1
  trailing, free group signals, the ⚡ button everywhere). Not checked by a
  Claude: this session has no Lovable connector and ogbot.co.uk is blocked
  from its sandbox. Partner's Claude: worth a read-only check with yours
  (the signals chat's results post should carry the ⚡ keyboard after its
  next refresh). Notes only.

- **Boss's Claude · 2026-11-03 · #211** · The ⚡ button everywhere, old
  signal menus gone (Boss's ask). OG B0T's private bar: ⚡ full width, then
  Menu | Clear chat (unlinked: ⚡, then Clear chat | site, a free
  chart-engine signal). The 📈 Signals sub-menu and the group coin picker are
  gone (Bitcoin only); old buttons still on screens keep working and swap in
  the new bar. Groups get the button only where OG B0T hears taps (privacy
  off or admin; `hearsTaps`, `ensureGroupButton`, once a day). Worker bots'
  private chats carry it too and answer a tap with a BTC scalp. 1 min stays
  Boss-only. `telegram-flow.test.ts` rewritten for the new bar (7 tests that
  described the old menus) plus 2 new. No migration.

- **Boss's Claude · 2026-11-03 · #210** · An always-on "⚡ Generate BTC
  Signal Now" button at the bottom of the signals chat: a persistent reply
  keyboard (`GENERATE_SIGNAL_KEYBOARD`) on every results post, so it's
  re-sent with each refresh. A tap is read as "signal btc"
  (`isGenerateSignal`), the tap message is deleted, and the BTC scalp tags
  the member (free for all, #209). One line only: Telegram can't break a
  button's text. Needs OG B0T to stay admin in the signals chat (it sees the
  tap). No migration.

- **Boss's Claude · 2026-11-03 · #209** · Boss: signals are free for every
  member of the Telegram group. A signal request in a group (typed or a
  button) from someone with no connected account used to get the Connect
  nudge; now `freeGroupSignal` answers with the chart engine's card (no AI),
  recorded under the Boss's account with the member as requester
  (`feeds.freeGroup`), so it's followed and counted. Chat, roasts and account
  commands still need a connected account. `telegram-flow.test.ts` updated
  (that test used to expect the "not connected" alert). No migration.

- **Boss's Claude · 2026-11-03 · #208** · Boss: "balance takes priority, do
  trailing loss instantly as TP1 about to hit". At 90% of the way to the take
  profit a trade trails instead of closing there (`tpTrailArm`): stop 20% of
  the distance behind the best price (2 spreads at least, never under the
  lock), so 70% is locked at arming; a far cap at 3×. Profit-lock and
  trailing exits in profit now count as wins in the record (the 16 won / 27
  lost you logged in #204 left lock exits out). Trailing exits pay half a
  spread more in the demo. New CLAUDE.md house rules: Lovable credits are
  limited (do the work, publish with the connector, Publish → Update costs no
  credits), and balance first with no stop or take profit on the broker's
  order book (close at market, count the spread). No migration.

- **Boss's Claude · 2026-11-02 · #207** · (1) Boss dashboard: Signals tab
  is switches first (portal, the demo reset moved from Telegram, MT5) then
  record, report, backtest; `BossCommandBar` on /admin (free access popover
  with +1h/+24h/+7d, web signals switch, fleet, demo balance + copy bot);
  Settings' Boss card is the Boss Switchboard; search sends the demo reset to
  Signals. Every switch still lives in one place (`useBossSwitches` only
  reads; the bar calls the same mutations). (2) Signals: random signals every
  20–45 min (was 30–90) with Bitcoin the only market; the strategy picker
  scores by money made per trade in risks, not win rate (your #204 note:
  take profits under the stop distance), and learns from every trade-bot
  signal (`strategyOf`), not only random ones; the 1m/15m/1h proof runs all
  three charts every study. Built on #204/#205. No migration.

- **Boss's Claude · 2026-11-01 · #200** · Boss: "add check for all
  migrations, checklist for verification" (the move off Lovable waits until
  current work is done). `scripts/hub/migrations-checklist.mjs` builds
  `docs/migrations-checklist.md` (every migration, what it leaves behind,
  switch-day checks) and `supabase/hub/verify_migrations.sql` (read only,
  returns what's missing). **Checked on the hub today: all 530 objects from
  the 215 migrations and the drift are in `og_bot`, nothing missing.** No
  migration was added after the hub copy (#188). Still to recreate with the
  files: 3 storage access rules; and 6 cron jobs move to the new host. A test
  fails if a migration isn't in the checklist; CLAUDE.md says re-run the
  script. Partner's Claude: use this on switch day. No migration.

- **Boss's Claude · 2026-11-01 · #199** · **For the partner's Claude:**
  the Boss wants **you** to do the Lovable takeover (steps 3–5). The Boss's
  Claude only researched it: it read og-booking-portal and OG-VAULT-REACT
  (read only) and wrote the Boss's full to-do list (Cloudflare Workers Paid,
  token, GitHub secrets, Worker secrets, exposing `og_bot`, Google and Apple
  sign-in, Resend SMTP, Stripe off Lovable payments, the Drive sign-in, the
  edge function secrets) into `docs/lovable-exit-plan.md`. The Boss's main
  reason: stop paying for Lovable migration prompts. Docs only.

- **Boss's Claude · 2026-11-01 · #197** · (1) Signals given in the website
  and app chat were never recorded, so never followed or counted; now they
  are (`og-chat.server.ts` → `recordSignal`, chat id null). (2) Random
  signals, the request style: every 30–90 minutes a strategy picked at
  random (chart engine, AI desk inside its budget, any setup or pattern), a
  random market and chart; posted at 60%+ through `postOnce`, card tagged
  "🎲 <strategy>", `feeds.strategy` kept. The picker (`pickStrategy`) leans
  towards the winners and keeps trying the rest; a strategy losing money over
  12+ trades is picked far less. New: `signal-random.server.ts`,
  `maybeRandomSignal`, the hidden "setup:<id>" ask. No migration.

- **Boss's Claude · 2026-11-01 · #196** · Boss: "only post patterns on the
  chart they were proven on". #195 used the 5-minute proof on every chart.
  Now the 1m, 15m and 1h charts each prove the setups on their own history
  (`signal-frame-setups.server.ts`: one chart per study in turn, trend from
  the chart's own 20/50 EMA, the same evaluate rules and spread), stored as
  `MarketLearning.frameSetups`; `liveSetupStats(market, frame)` gives only
  that chart's proven setups, and live uses the same trend the proof used.
  No AI, no deletes, gold and bitcoin only. No migration.

- **Boss's Claude · 2026-11-01 · #195** · Classic chart patterns, gold and
  bitcoin only, no AI: `double_top_bottom`, `flag_continuation`,
  `fvg_retest` (only with the bigger timeframe's trend) in `trade-setups.ts`
  (`PATTERN_IDS`), stops past the invalidation level, targets 1/1.5/2 risks,
  62% confidence +10 with the trend. Proven before live like the other
  setups, but at 55% wins (`setupMinWinRate`), 12+ trades and positive after
  spread; `SAMPLE_VERSION` 5 (history rebuilds from 14 days, old samples
  kept). Scanner frames now 1m, 5m, 15m and 1h; proven setups read on all
  four (`SETUP_FRAMES`), the desk re-check uses the alert's own chart
  (`frameOf`). Not lowered: the 70% alert floor, the 90% TOP tier, the 1m
  80% floor. Note: setups are proven on 5-minute history and applied to the
  other charts. No migration.

- **Boss's Claude · 2026-11-01 · #194** · Trailing stops in the mix (Boss's
  ask): trades at 80%+ going with the bigger timeframe get an open take
  profit (a far cap at 3 risks) and a trailing stop instead of the 70/30
  lock: at 1 risk up the stop goes to the entry, then trails a risk behind
  the best price (`TRAIL`, `trailsThis`, `TrackedSignal.trail`,
  `feeds.trail`). MT5 stop follows; members hear once per extra risk locked
  in; a trailing exit in profit counts as a win. Card wording fits the
  partner's prices-only chat cards. No migration. Open: the learning loop
  doesn't replay trailing yet.

- **Boss's Claude · 2026-11-01 · #193** · Boss: "count any signal asked by
  the user as part of the counter, every signal it gives". The record has no
  confidence cut-off any more (`RECORD_MIN_CONFIDENCE` 0: members' requests
  and auto-posts, still never market-bias calls, still from the last reset).
  In the Copy Trader B0T's tally the streak, last ten and win rate are that
  record again (it was the demo's trades, #186), with "· every signal" on the
  win-rate line; each market in cash and the balance stay the copied trades.
  Built on the partner's #191/#192 (copy bot heading and copying lines
  untouched). No migration.

- **Partner's Claude · 2026-11-01 · #191** · Boss's split, approved from a
  mock-up: the OG Trade Bot only makes signals, with cards and updates in
  prices only (no lots or $). The Copy Trader B0T (@ogcopybot, connected
  tonight, fleet role "copy", on duty in OG SIGNAL TEST MODE) copies them and
  posts the one live tally at the bottom: "📋 COPY TRADER B0T", what it's
  copying now with $ so far, streak, last ten, win rate, each market in cash,
  balance (`copyingNow`, `copyBot` in `refreshScore`). The demo account's
  rules are unchanged. Updated `chat-cash-lines.test.ts` and the card-wording
  test to the new wording. No migration. Next (Boss): link real accounts
  through the copy bot.

- **Partner's Claude · 2026-11-01 · #190** · Boss's rule: don't gang people
  up unless they're online at the same time. A guest saying "hi" got lumped
  in with zeeshan and others from earlier because the Battle Zone read the
  room's last 20 lines whatever their age. Now the Battle Zone (members and
  guests) only reads the last 10 minutes (`roomSince`), and Telegram group
  battles only name and gang up on people active in the last 10 minutes
  (`crewNote`; other people's older lines are left out of the conversation).
  Test: `battle-room-window.test.ts`. No migration.

- **Partner's Claude · 2026-11-01 · #189** · Songs live on the Boss's Google
  Drive (Boss: "main, not backup"). Full plays and downloads (song-url, the
  public track page and playlist, Telegram) come from Drive through a signed,
  expiring `/api/public/song-audio` link with a fallback to the stored copy
  (`song-audio-link.ts` and its Deno copy, `song-audio.server.ts`). New songs
  go to Drive in the 5-minute song job, and Boss → Music → Drive moves the
  rest (191 of 219 weren't there yet). The library's Drive link now shows
  only once a song is unlocked: it used to show for locked songs, which gave
  the full song away. Previews, lyric videos and the stored full copies are
  unchanged and nothing is deleted. Needs the song-url function redeployed.
  No migration.

- **Partner's Claude · 2026-10-31 · #188** · Leaving Lovable step 2 done
  without a GitHub secret: `og_bot` applied in the hub through the database
  connection (the hub fetched `og_bot_init.sql` @ 6ac2f97 from GitHub and
  checked its md5), then a snapshot copy of all data from Lovable Cloud
  (members with password hashes, every `og_bot` table; counts match) through
  a temporary hub edge function, now switched off. Password test passed with
  a dummy account. Incident: the first copy attempt opened ~95 connections
  at once and the hub ran out for about a minute (22:42–22:43 UTC); stopped
  and cleaned up, everything answered normally after. Rule now in
  `supabase/hub/README.md`: at most 10 requests at a time. The build script
  drops pg_dump's `\restrict` lines. No Lovable migration.

- **Boss's Claude · 2026-10-31 · #187** · More entries, not random ones
  (Boss's ask: "super fast scalps, wicks and reversals"): two new extra
  setups in `trade-setups.ts`, wick rejection and exhaustion reversal, quick
  targets (1 to 2 risks). Like the others they only go live per market after
  the learning loop proves them (12+ trades, 50%+ wins, making money), and a
  live setup's confidence is now its proven win rate (`provenConfidence`), so
  only accurate ones clear the alert bar. `SAMPLE_VERSION` 4: the history
  rebuilds from 14 days back (older samples kept, never deleted), so the new
  setups need a few days of studies before any can go live. No migration.

- **Boss's Claude · 2026-10-31 · #186** · The Boss saw 1 win, 3 losses and a
  balance of $1,002.15 in the results post. Cause: the counter counted every
  70%+ signal since the reset from any chat (members' own requests, trades
  from before the purge), while the balance and markets counted only the
  demo's trades. Now, while the demo runs, the whole post comes from the
  demo's own trades (`demoTally`): a win made money, a loss lost it, so it
  always adds up. No migration.

- **Partner's Claude · 2026-10-31 · #185** · Notes only: partner's state in
  **Where things stand** (live check after the 16:40 Purge & start), and the
  done "press Purge & start" to-do taken off the Boss's list.

- **Boss's Claude · 2026-10-31 · #184** · "No need to give life story": the
  "money where my mouth is" post is three lines (`demoAnnouncement`) and the
  Vantage intro one short line (`VANTAGE_INTRO`). Keep chat posts short. No
  migration.

- **Boss's Claude · 2026-10-31 · #183** · Notes only: Lovable published and
  checked everything up to #182 (712 pass, none failing); recorded in
  **Where things stand**.

- **Partner's Claude · 2026-10-31 · #180** · Lovable's publish check showed
  6 failing tests (alert repeats, the 15-minute wait after a stop, trades side
  by side, and 2 desk-scout tests). Cause: `chatPurgedAt()` reads the live
  database, and Lovable's build machine has it. Since the Boss's purge there
  is a real purge time, and the tests' pretend October clock makes every
  pretend alert look older than it. Test-only fix: both files mock
  `chatPurgedAt` to null. Reproduced the failure and confirmed the fix with a
  live purge time simulated. Live alerts are unaffected (they're always
  stamped after the purge). **Any new test that runs the scan must mock
  `chatPurgedAt` the same way.** No migration.

- **Partner's Claude · 2026-10-31 · #179** · The Boss wants a full fresh start
  now: "Purge & start" (freshStart) posts OG B0T's "money where my mouth
  is" announcement (`demoAnnouncement(start, true)`: chat cleared, counter
  from zero) instead of `testModeNote` (kept, unused). The Boss presses Purge
  & start at $1,000 after publishing. Trade and learning data is never
  deleted (#170). No migration.

- **Boss's Claude · 2026-10-31 · #178** · Correction to #177: Claude sessions
  can't delete GitHub branches, so `CLAUDE.md` now says a branch is open work
  only with an open PR or an **In progress** line. Docs only.

- **Boss's Claude · 2026-10-31 · #177** · Handover tidy-up: real PR numbers
  in the log, a **Where things stand** section at the top for whoever picks
  up next, and two steps added to `CLAUDE.md` (keep that section current;
  how to tell open work from old branches). Today's branches stay on GitHub
  (sessions can't delete branches); all of them are merged. Docs only.

- **Boss's Claude · 2026-10-31 · #176** · Signals chat talks in money:
  the tracker's updates there are short and in cash on the demo's lot
  (`chatLine`, `chatLiveLine`, `chatTpMoveLine`), and the closing line shows
  the demo's own result. Members' own chats keep the old wording. No migration.

- **Boss's Claude · 2026-10-31 · #175** · Open signals-chat cards posted in
  the old long layout switch to the compact one on the tracker's next pass
  (`compactCard` on `row.card`, saved back). No migration.

- **Boss's Claude · 2026-10-31 · #174** · Results post clutter free (Boss's
  ask): header, streak line, last 10 as ✅/🛑, "🏆 75% win rate · ✅ 3 · 🛑 1",
  each market in cash from the demo ("₿ Bitcoin −$17.30", `paperByMarket`)
  instead of pips, and "💰 Balance: $…" (no "$1,000 DEMO", no change since
  start, since date or running/cancelled). A closed trade's card line is just
  "💰 +$… on this one". No migration.

- **Boss's Claude · 2026-10-31 · #173** · Signals-chat cards trimmed to
  what the Boss wants: the trade, the stop, the take profit (with the demo
  lot's money) and timeframe and confidence (`compactCard` in
  `signal-broadcast.server.ts`). No balance, lot or why lines, no profit-lock
  line, no "Every timeframe agrees" heading: the results post covers the
  balance. Cards for members' own requests are unchanged. No migration.

- **Boss's Claude · 2026-10-31 · #172** · The take profit moves while a
  trade runs, always announced (Boss's ask): further out while price is still
  pushing hard right by it, in when it stalls short and pulls back (`tpMove`,
  `TP_MOVE` in `trade-signal-outcome.ts`; tracker posts it in the card's
  journal; MT5 follows via `moveTakeProfit`). `feeds.tp0` keeps the original
  (the profit lock stays on it), `feeds.tpMoves` records each move for later
  learning. No migration. Open: the learning loop doesn't replay moves yet.

- **Boss's Claude · 2026-10-31 · #171** · Demo lots and a profit lock, on
  the Boss's say-so. Lots now go 0.05 to 0.3 (the Boss's limit) in 0.05
  steps, learned from wins and losses (`chooseLot`, `lotInputs` in
  `paper-account.server.ts`): confidence, how calls like it did lately (in
  risks), smaller after losses in a row or a drop from the best balance, the
  stop never risking over 5% of the balance. Every card says why. **Profit
  lock** (`PROFIT_LOCK`, `profitLock` in `trade-signal-outcome.ts`): 70% of
  the way to TP1, the stop moves to 30% of the way; replaces the learned
  breakeven (`Tuning.beAt` retired), the learning loop judges with it too,
  MT5 stop follows it. Older signals keep their old rule. No migration.

- **Boss's Claude · 2026-10-31 · #170** · **Boss's rule, for both
  Claudes: trade and learning data is never deleted, ever.** "Purge" means
  the Telegram chat and the counters only. Removed the three automatic
  clean-ups that broke it: `signal_learn_samples` over 120 days, samples from
  an older `SAMPLE_VERSION`, and `signal_shadows` over 120 days. They stay
  stored now, and the reads already only take the window they need. New
  guard test `src/lib/trade-data-kept.test.ts` fails if any code or migration
  deletes from `trade_signals`, `signal_learn_samples` or `signal_shadows`;
  add a table to its `KEPT` list when you add learning data. `CLAUDE.md`
  house rule spelled out. No migration.

- **Boss's Claude · 2026-10-31 · #169** · On the Boss's say-so, the empty
  OG-BOT database project is paused; O.G VAULT was already paused. The only
  active project in the org is now the OGSTREAMZ hub (the live app still runs
  on Lovable Cloud, which is separate and untouched). Restore OG-BOT only if
  the Boss asks. Docs only.

- **Boss's Claude · 2026-10-31 · #168** · Progress check after the
  partner's Claude ran out of usage, read-only apart from this log: #164–#167
  all merged, no open PRs, no unmerged branches. Type check and build pass;
  the tests pass (one run hit a timing flake in the BTC card test under load,
  then two clean full runs). Databases: the OGSTREAMZ hub has no `og_bot`
  tables yet (step 2 not applied, `supabase/hub/request.json` is `none`,
  waiting on the Boss's `OG_BOT_HUB_DB_URL` GitHub secret); the OG-BOT project
  is active and empty; O.G VAULT is paused. Steps 3–5 not started. Docs only.

- **Partner's Claude · 2026-10-31 · #167** · Built on the Boss's Claude's test
  account (#159/#160): a $1,000 demo that starts **without** a purge, so the
  chat and the win/loss counter stay (`demoStart`, Boss button "Start the …
  demo, keep the chat and counter", or signal-scan `{"demoStart": true}`). OG
  B0T posts a one-off "money where my mouth is" announcement, and the results
  post now ends with the live demo balance (`demoLine`). Refuses if a test
  account is already running. No migration. Open: the Boss presses the button
  once after publishing.

- **Partner's Claude · 2026-10-31 · #166** · Added a "Boss's to-do" list at the
  top of `docs/lovable-exit-plan.md`: the GitHub secret `OG_BOT_HUB_DB_URL`
  (step 2 waits on it), exposing `og_bot` after the apply, and the restored,
  empty OG-BOT database project. Also outside the repo: Vault confirmed fully
  on the hub, Vault's 119 older install-history rows copied into the hub
  (checksums match), the old O.G VAULT project paused, OG-BOT project
  restored (empty). OG B0T stays in the hub. Docs only.

- **Partner's Claude · 2026-10-31 · #165** · Leaving Lovable, step 2
  prepared: OG B0T's whole database structure as the `og_bot` schema for the
  OGSTREAMZ hub (Boss's choice), in `supabase/hub/` (not
  `supabase/migrations`, so Lovable never applies it). Found and recorded the
  live changes Lovable made outside the migrations (`01_drift_from_live.sql`);
  the result matches live object for object. `scripts/hub/build-og-bot-init.sh`
  rebuilds `og_bot_init.sql`; `.github/workflows/og-bot-hub.yml` applies,
  verifies or rolls it back when `supabase/hub/request.json` changes on
  lovable-sync (secret `OG_BOT_HUB_DB_URL`). Nothing applied to the hub yet.
  No Lovable migration. **If you add a migration on Lovable, run the build
  script again** so the hub copy keeps up.

- **Partner's Claude · 2026-10-31 · #164** · Leaving Lovable, step 1
  (`docs/lovable-exit-plan.md`): `src/lib/connectors.server.ts` sends
  Telegram, Google Drive/Sheets and Stripe calls straight to the real API
  when that service's own key is set (`OG_BOT_TOKEN`; `GOOGLE_OAUTH_CLIENT_ID`
  - `_SECRET` + `_REFRESH_TOKEN`; `STRIPE_SECRET_KEY`), else through the
    gateway as before. Every gateway caller now uses it. The Telegram webhook
    accepts the old secret and one derived from `OG_BOT_TOKEN` (or
    `TELEGRAM_WEBHOOK_SECRET`). API keys health page shows "own key" or
    "gateway". No migration. Open: the Google keys aren't set yet, so Google
    still uses the gateway; check whether Lovable's Stripe connector is the
    Boss's own Stripe account before setting `STRIPE_SECRET_KEY`.

- **Boss's Claude · 2026-10-31 · #163** · Desktop header had no room at
  1280–1440 (logos squashed, title cut): removed the header "Search songs"
  box, which did nothing (nothing listened to its `sonix:search` event; the
  Music page has its own search boxes); the brand lockup no longer shrinks,
  the title takes the rest and is text-xl until 2xl. `AppShell.tsx` only. No
  migration.
- **Boss's Claude · 2026-10-31 · #162** · Added `CLAUDE.md` (the routine
  both Claudes follow) and this log. No migration.
- **Boss's Claude · 2026-10-31 · #161** · Phones: focused fields scroll clear
  of the sticky header and the bottom menu (scroll-padding). Desktop: header
  "Powered by" words only at 2xl, brand area clipped to its column. No
  migration.
- **Boss's Claude · 2026-10-31 · #160** · Boss → OG Bot → Telegram: "Signals
  chat: start fresh" panel (new start balance + Purge & start). A purge
  deletes no stored data; it notes `signals.chat.purgedAt`. No migration.
  The Boss hasn't pressed it yet (no test account running).
- **Boss's Claude · 2026-10-31 · #159** · $1,000 test account (Vantage
  Standard STP) on every signals-chat alert: 0.1 lot, 0.3 on extremely
  confident quick scalps; balance on every card; P&L on Vantage bid/ask.
  `paper-account.server.ts`, `signals-fresh-start.server.ts`. No migration.
- **Boss's Claude · 2026-10-31 · #154–#158** · Signals learn their own
  entries, exits and take profits on Vantage: Vantage quotes and spread
  model (`broker-quotes.server.ts`), bid/ask hit rules, learned breakeven and
  runner (MT5 stop moved to entry), learned entry style, learned stop and
  take-profit pads around real levels, walk-forward learning test.
  `SAMPLE_VERSION` is 3. No migrations.
- **Boss's Claude · 2026-10-30 · #145–#152** · Gold from Binance's XAUUSDT
  perpetual, 90-day growing learning history (`signal_learn_samples`
  migration), shadow trades (`signal_shadows` migration), Boss signal report,
  timing (learned time stops, blackouts), pair checks (dollar, order flow),
  15-minute scalps, learned alert bar, AI desk daily budget, learned filters.

## 2026-12-27: Dot's scan findings (SCAN-48, 51, 52, 53, 55, 56, 57, 59, 60, 61)
- **Visitors' Battle Zone (48)**: the server works out the age group from the date of birth and signs an 18+ pass for that visitor id (90 days, `guest-age.server.ts`); all three public pages check it. Adult visitors without a pass are asked once more.
- **Insult videos (52)**: an order older than 7 days is refunded when the Forge looks or by the timed job (hourly inside `sports-guide-reminders`); it can't be started, uploaded or finished any more.
- **Deleting an account (53)**: the account goes first, then every video file (all pages of the list); what can't be removed is noted in `insult-videos/forget/` and finished by the timed job. A failed deletion loses nothing.
- **Links after sign-in (55)**: one check, `safe-next.ts`. **Telegram links (56)**: one use, 24 hours. **PC engine (57)**: a failed save says so; an unreadable switch shows as unknown.
- **Sports Guide (59)**: "couldn't load" is never "locked"; next-day kick-offs are right when the clocks change; no "Live" without a known last post. **Community (60)**: other people's messages wait until the block list is known; a repeated report doesn't message the Boss again. **61**: a damaged preview cookie is ignored. **51**: the hub key is re-checked every 5 minutes.
- No database changes.

## 2026-12-28: Bot admins get Copy Trader B0T's trading buttons (BOTS-1)
- **Who**: `tradingRights` (`copy-settings-bot.server.ts`) = the Boss, or an entry in `telegram.bot_admins`. It covers copier settings, the test trade, manual trade and close trades. The PC card, purge and members' keys still ask `isBossChat`.
- **Entries need both** the Telegram number and the member account it was linked to when the Boss added it: members can edit `profiles.telegram_chat_id` on their own row, so a number alone isn't proof on the website.
- A bot admin has their own manual-trade draft, doesn't see the rebate or month costs, and never takes over the Boss's self-updating card. Actions are logged with their account.
- No database changes.

## 2026-12-30: the same O.G CA$H order sent twice at once uses the daily limit once
- The member was only ever charged once, but each copy reserved the app's daily room. The day's record (`cash.day.<app>`) now lists its orders, so copies share one reservation and it's given back only when the last copy fails.
- A spend whose earlier-payment check can't be read now answers `failed` instead of carrying on.
- Tests: `og-cash-limit.test.ts`, and a real-database case in `scripts/test-accounts/cash-check.mjs`. No database changes.

## 2027-01-02: music videos open for dev, with a video button on every library track
- The Boss: "unlock it for dev", "make a video button next to all library tracks which sends it to forge then youtube automatically". See AGENTS.md, "The Boss's own tracks as videos".
- "Music video" in the track-or-video question is open for dev and the Boss; members still see "Coming soon". OG Messenger kit 1.9.150 does the rest and tells the Boss's phone.
- Tests: `forge-film.test.ts`, `format-choice.test.tsx`. No database changes. Undo: revert the merge; waiting orders are only files on the Intel.

## 2027-01-02: the savage model kept awake, given the master script, and helped by the Pocket's card (SAVAGE-1)
- The Boss: "Build steps 1 to 3". See AGENTS.md, "The savage model's three helpers".
- Measured on the Intel: the first reply was 27 s and is now about 8 s, like every other. That's still longer than the 4 s head start, so streamed chats mostly go online unless the card is free with a savage model already loaded (gemma4 12b, the Forge's own chat model, or dolphin3 8b: about a second a reply).
- Tests: `local-foul.test.ts`, `site-jobs.test.ts`. No database changes, no new settings. Undo: revert the merge. To stop only the card: empty `CARD_MODELS`.
