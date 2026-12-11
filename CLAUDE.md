# Working on OG B0T (read this first, every session)

Two Claudes work on this repo: the Boss's and the partner's, each in its own
account. Neither can see the other's chats, so the repo is how they stay in
sync. Follow this every time.

## Before you start any task

1. `git fetch origin` and look at what's new on `lovable-sync` since you last
   worked: `git log --oneline -30 origin/lovable-sync`. Read the commit
   messages and, for anything touching what you're about to change, the diff.
2. Read `docs/claude-sync-log.md`: the newest entries, the **In progress**
   list at the top, and the **To-do list (handover)** under it. When the Boss
   says "to-do list" or "handover", that's the section he means.
3. Check open pull requests and branches pushed in the last day. If another
   Claude's open work touches the same files as your task, don't edit them in
   parallel: say so to the person you're working for and wait, or build on
   top of it once it's merged.
4. Read the parts of `AGENTS.md` that cover what you're changing. It's the
   living record of how everything works.
5. Always branch from a fresh `origin/lovable-sync`.

## While you work

- Add your task to **In progress** in `docs/claude-sync-log.md` on your
  branch, and push early (a draft PR is fine), so the other Claude can see it.
- Never revert, rewrite or delete the other Claude's work without the Boss
  saying so. If something of theirs looks wrong, explain it instead.

## Before you merge

1. `git fetch origin` again. If `lovable-sync` moved, merge it into your
   branch and run the checks again.
2. Checks: `npx tsc --noEmit -p .`, `npx vitest run` (only
   `src/lib/routes.smoke.test.ts` fails in the sandbox), and
   `NODE_OPTIONS=--max-old-space-size=6144 npx vite build`.
3. Update `AGENTS.md` for any behaviour you changed. Added a migration?
   Re-run `node scripts/hub/migrations-checklist.mjs` (a test fails until
   you do), so `docs/migrations-checklist.md` stays complete.
4. Add an entry to `docs/claude-sync-log.md` (newest at the top of
   **Log**, with the real PR number, not "this PR"), take your line out of
   **In progress**, and refresh **Where things stand** so the other Claude
   can pick up from there.
5. PR into `lovable-sync` and merge. Lovable picks up every merge by itself
   (check `latest_commit_sha` with the Lovable connector's `get_project`).
   Then publish it yourself with the Lovable connector's `deploy_project`
   (project 07659a42-5b68-4c8b-83b5-ee9a625dbb92) and check it yourself: the
   live site's code at ogbot.co.uk, and the database through `query_database`
   (read-only checks). The Boss wants Lovable to do as little as possible, so
   only give the person a Lovable prompt for what you can't do: a new
   migration Lovable must apply, or a secret only they can enter.
6. Old branches stay on GitHub (Claude sessions can't delete them). A branch
   only counts as open work if it has an open pull request or a line under
   **In progress**; anything already in `lovable-sync` is done.

## House rules

- PRs go into `lovable-sync`. Lovable builds and hosts the site from it and
  mirrors `supabase/migrations/` into `drizzle/migrations` itself.
- "Don't break anything": a missing table or secret makes a feature quietly
  do nothing, never crash. Migrations are idempotent (`IF NOT EXISTS`).
- **Every sub app and module uses ogbot.co.uk's own theme (the Boss, 2026-12-05).** Same tokens
  (`bg-card`, `border-primary`, `shadow-card`, `font-display`, `text-coin` for accents), the same
  buttons and glass cards. Emerald, rose and amber only mean good, bad and careful. Build new
  screens from `src/components/signals-app/ui.tsx` (already themed) instead of a new look.
- Brand: **OG B0T** (letter O, zero only in B0T). Never "Supabase" in
  anything users see. No blue text: foreground, muted, emerald, rose, amber.
- **The paid subscription is OG B0T PRO, never "VIP" in anything users see
  (the Boss, 2026-11-15).** Say PRO / OG B0T PRO / PRO ID. Members who own
  both PRO and the OG Vault pass get the **REAL OG** badge. Code names stay
  as they are (`vip` role, `og_vip_*` Stripe lookup keys, `og_vip_id`,
  `isVip`), and the OG VAULT app's own "VIP" tier is separate.
- **The currency is O.G CA$H, exactly that spelling (the Boss, 2026-12-07).** Never "OG Coins" or "coins"
  in anything users see. It's the main currency for every OGSTREAMZ app, beside card payments, worth
  5 O.G CA$H = £0.99, with no cash-out. Code names stay (`coins`, `coin_transactions`, `coin_balance`).
- **Never use the word "roast" (the Boss's rule, 2026-11-03).** Say **cuss
  battle** (to cuss = to diss someone for fun) in anything you write: app
  copy, bot replies, cards, docs and messages to the Boss. Old "roast" text
  still in the app gets changed to cuss/cuss battle when the Boss says so.
- Never commit, paste, print or log secrets or Telegram API URLs.
- Never edit `src/routeTree.gen.ts` by hand. Route files export only `Route`.
- No AI model names or IDs in commits, PRs or code.
- Group roasts never use paid AI. The AI desk's automatic runs have a daily
  budget and never use OpenRouter (the roasts' allowance).
- Stored trade and learning data is never deleted, by anyone, ever: not by
  a purge, a clean-up, a retention job or a migration. That covers
  `trade_signals`, `signal_learn_samples`, `signal_shadows`, the learning
  settings and every other table the signals learn from. When the Boss says
  "purge" it means the Telegram chat and the counters only (the purge notes
  a time and everything before it stops counting); the backend data stays
  for the AI to keep learning. Reads limit themselves to the window they
  need instead of anything being deleted.
- The Boss trades on Vantage, Standard STP (no commission, spread only).
- **Never say "real account" in Telegram (the Boss, 2026-11-28: "no need at
  all ever").** Say the balance, "your account" or "account balance".
- **Lovable credits are limited (the Boss's standing rule, for every
  project).** Do all the work yourself: code, checks, merging, publishing
  with the Lovable connector, and read-only checks. Never send the Boss a
  Lovable chat prompt for something a Claude can do; if a Claude really
  can't (a new migration Lovable must apply, a secret only the Boss can
  enter, or no Lovable connector in this session), say so, and remind the
  Boss that clicking Publish → Update in Lovable costs no credits.
- **Free AI keys are shared across every project (the Boss, 2026-11-07).**
  Groq, Gemini free tier, OpenRouter free models and Pollinations keys can
  be reused by all the Boss's apps: reuse them, don't ask for new ones per
  app. They still only go in secret stores (Supabase Edge Function secrets,
  Cloudflare or Lovable secrets, the API vault), never in chat or code.
  Their universal names (every app): `FREE_GROQ_API_KEY`, `FREE_OPENROUTER_API_KEY`,
  `FREE_POLLINATIONS_API_KEY` (each with `_2`), `FREE_GEMINI_API_KEY_1`..`_3`, and the
  paid `PAID_GEMINI_F196`. Read them through `envKey()` (old names still fall back).
- **Independent of Lovable (the Boss's aim, 2026-11-07).** Lovable is to be
  the editor only. New server code that needs a secret goes in a Supabase
  Edge Function in the OGSTREAMZ hub (named after the app; the hub's secret
  key is built in), with its secrets in Supabase, so Lovable needs no
  secrets and hosting can move freely. Padel Rival goes first.
- **The Copy Trader B0T copies every signal, good or bad (the Boss's rule,
  2026-11-03).** It copies everything the signals bot posts and never picks
  its own trades. So accuracy work goes on the signals bot: what it posts,
  how it reads the chart, and its estimate of when the next signal is
  likely. Change the copy bot only for how it copies (lots, tally, display).
- **The signals group gets a card for every strategy except HFT and flood (the Boss, 2026-12-07: "Only
  post signals from all other strats other than HFT and flood").** The copier's HFT and 1-minute flood orders
  (`mt5_trades.flood`) are announced by the copy bot only, never posted as signals, even when they fill.
- **Phone apps stay store-safe (the Boss's rule, 2026-11-03, for every app).**
  The Android/iOS apps load the live website, so anything that makes Google
  Play or App Store approval hard hides itself in the app at runtime
  (useIsNativeApp / Capacitor.isNativePlatform) and the website keeps it:
  trading (signals, market calls, brokers, copy trading, MT5), OG VAULT and
  the Vault Pass (IPTV logins, installing apps from outside the store), and
  paying for digital goods outside the store's billing. List and helpers in
  `src/lib/native-policy.ts`. New features like these are website-only from
  the start. Never break the website to do it, and keep the Android project
  building in Android Studio.
- **The Boss has no limits, anywhere (the Boss, 2026-12-04).** His own access never expires and has no
  device, usage or count limit in any product (the copier uses his master token `copy.feedToken`; build
  every new limit with a Boss bypass). Every checkout he starts goes through the real Stripe flow at £0
  (`bossFreeCheckout`, the 100%-off coupon `OG_BOSS_FREE`) so he can see it without spending.
- **OG SIGNAL BOT keys: expiry and one bot per key (the Boss, 2026-12-04).** Each member key runs on one
  PC and one MT5 account at a time and stops opening trades when it expires. This is "for now, at the
  current free price": ask the Boss again before changing the price or the device limit.
- **Pending limit orders may be cleared at any time without asking (the Boss, 2026-12-05: "u have
  permission to clear pending limit orders at anytime. Even if its open. Dont ask me").** Cancel or
  hand back to the bot any waiting order, and fix the book, as soon as it's wrong; markets move first.
- **The signals run on the Boss's PC (OG SIGNAL ENGINE, the Boss, 2026-12-09), installed once, forever.** The PC runs the
  signal scan and watch code built from each deploy (`tools/signal-engine`) and updates itself within 5 minutes, its
  starter too, rolling back a version that crashes on start. Keep it building (`src/lib/signal-engine.test.ts` fails
  otherwise) and never require a reinstall: change `RUN.bat` or the installer only if there is no other way.
- **Database and cloud credits go to the PC (the Boss, 2026-12-10: "Create workers on local pc from now if anything uses
  database query credits" and "Same for cloud credits").** From now on, any repeating job, heavy read or polling loop is
  built as a worker in the OG SIGNAL ENGINE on the Boss's PC (`tools/signal-engine`, reading and writing the PC's own
  database where it can), with the cloud only as the fallback when the PC is quiet. Before adding anything that runs
  on a timer or on every request in the cloud, say why it can't run on the PC. Members' apps and bots still talk to
  the website, never to the Boss's home PC.
- **Balance floor (the Boss, 2026-12-10): no bot opens a trade while the account is under 20 in its own currency** (USD,
  GBP...). Waiting orders are cancelled; open trades keep their stop and take profit. Every new way of opening trades
  must check `belowFloor` (mt5-autotrade.server.ts) or, in the Windows copier, `under_floor()`.
- **No trade loses more than $30 (the Boss, 2026-12-11: "Set new rule so max loss on any trade is capped at 30usd", then
  "Dont worry about cancelling or not using those orders, just close manually if it hits the cap").** Trades, lots and
  waiting orders are left as they are; any open trade whose loss (profit + swap) reaches `MAX_TRADE_LOSS_USD` is closed
  at market (`enforceMaxLoss`, every follow run; in the Windows copier `close_at_loss_cap`, 30 in the account's own
  currency, every poll). Never cut lots, skip trades or cancel orders for this cap.
- **Keep learning, keep changing (the Boss, 2026-12-10: "Always change up strat to avoid loosing, constantly learn and keep
  self improving starting now").** Every strategy is judged on its own newest results and changes itself: what keeps
  losing goes on the bench (`marketBenched`, `floodSessionOff`) with a test trade every few hours (`probationDue`), and
  trading moves to what's winning instead of stopping. Every new strategy or setting must come with its own results
  check and bench, and any Claude working on trading looks at the latest results first and improves what's losing.
- **Never stop trading at the weekend (the Boss, 2026-12-05).** Forex is shut, so trade what's open
  (crypto) and add pairs Vantage offers when they're the best setups.
- **Balance first, and every trade carries its stop loss and take profit at the broker (the Boss, 2026-11-30: "change rule").** Protect
  profit before chasing it. Each order goes to Vantage with the bot's stop loss and first take profit, so the trade still has both if the bot disconnects. The bot still manages the trail, the half close and the runner, and closes at market when its own levels are reached. Every result counts the spread (a buy closes on the bid, a sell on the ask).

## Meshy AI and LTX video on the OGSTREAMZ hub (owner's standing rule, 2026-11-29: every repo on the hub, now and in future)

- The OGSTREAMZ hub (Supabase project `zqwngcndkxgxuwqyxihi`) has the secret `MESHY_API_KEY` and a shared helper, the Edge Function **`ogstreamz-meshy`** (source in the CoDUB-Launchpad repo, `supabase/functions/ogstreamz-meshy/index.ts`). An app's **server** calls it with the hub service-role key: `POST { action: "balance" }`, `{ action: "image_to_3d", image_url, app }` → `{ task_id }`, `{ action: "status", task_id }`. Never call it from a browser and never put the key in an app.
- Claude sessions in the owner's OGBOT cloud environment can also call `https://api.meshy.ai/openapi/v1/...` directly: the network proxy adds the key. Never paste, print or log it.
- **Use Meshy as an aid, never the only way to make art.** It turns an **input image** into a 3D model and renders, so it needs a starting image first (an existing render, a sketch or a photo the owner provides). Plan another route when there's no suitable image.
- Credits are limited: make a few test renders and get the owner's OK before using more, and say how many credits you used. Keep files small (WebP), no real people or brands, and keep anything children see safe and friendly.
- **LTX video (owner, 2026-11-29).** The hub also has the secret `LTX_API_KEY` for LTX (Lightricks) video: text-to-video, image-to-video and audio-to-video, with sound. Use it the same way as Meshy: **an aid, never the only way**. Best results come from feeding it a good still (for example a Meshy render) and animating it. Make short test clips first and get the owner's OK before using more credits, say how many you used, keep clips short and small (load only on play), never fake product screens or features (real product demos stay real screen recordings), and no realistic children: characters and the CoDUB robot only. Claude sessions in the owner's OGBOT environment can call the LTX API directly once its key is saved there (the proxy adds it). There's no shared hub helper for LTX yet: add one (like `ogstreamz-meshy`) when an app first needs it.
