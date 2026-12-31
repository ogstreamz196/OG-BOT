# Moving OG B0T off Lovable

Five steps, in order. Every step is reversible, and the live app keeps running
on Lovable until the final switch (step 5). Each step's work and progress is
logged in `docs/claude-sync-log.md`.

Keys and passwords never go in chat or in the repo. They go only in the
Lovable secrets form (today) or the Cloudflare and Supabase dashboards
(later).

## Status 2026-12-31: switched (the Boss: "move original on to v1.ogbot.co.uk and new one on to ogbot.co.uk")

- **ogbot.co.uk and www.ogbot.co.uk run on the Intel** (tunnel `og-bot-intel`, same as beta) with the hub's `og_bot`. www
  forwards to ogbot.co.uk. Lovable's own claim on a name wins for about a minute after the DNS change; that is normal.
- **Way back:** in Cloudflare DNS set `ogbot.co.uk` and `www` to `A 185.158.133.1`, DNS only.
- **Not working until its key is in site.env:** songs playing (Google Drive: `ADD GOOGLE DRIVE.bat`), new songs (Suno, `ADD OTHER KEYS.bat`, in
  site.env and the hub's function secrets), payments (Stripe, `ADD OTHER KEYS.bat`; checked 31 Dec: the webhook is in the Boss's own account), the trade bot and RevenueCat calls.
- **Timed jobs** (`src/lib/site-jobs.server.ts`) run only once ogbot.co.uk is visited: member alerts, sports reminders, song
  retries, ended VIP roles, Telegram webhooks (re-signed with the bot's own token when Lovable's signature is refused).
- **The signal engine** is never offered a new version by the Intel's site, unless `ENGINE_UPDATES=on` is in site.env.
- **Still to do:** v1.ogbot.co.uk for the original (add it in Lovable's Domains, then its DNS); merge, never re-import, what
  members did on Lovable 29-31 December, because members now write to the hub.

## Status 2026-12-25 (Lovable's credits ran out; the Boss: "make everything on my intel and alternative cloudflare")

- **Step 1 done:** the hub's `og_bot` has every migration (5 missing objects added, `supabase/hub/10_catchup_2026_12_25.sql`;
  `verify_migrations.sql` returns nothing) and all 80 live tables. The data is still Lovable's: copied on switch day.
- **Step 3 started:** one setting, `DB_SCHEMA` / `VITE_DB_SCHEMA` (`src/integrations/supabase/db-schema.ts`, every
  `createClient` passes `db: dbSchema()`), points the site at the hub's `og_bot`; unset = `public` (today's Lovable site).
- **Hosting decided (the Boss, 2026-12-25: "Yes build it on my Intel, change the rule"): the Intel PC, not Workers Paid.**
  `.github/workflows/intel-site.yml` builds every code merge for a normal computer (release `intel-site`); the OG B0T
  SITE SERVER (`tools/site-server`) runs it at `C:\OG-SITE`, updates within 5 minutes, rolls back a bad build. Cloudflare
  Tunnel (free) carries **beta.ogbot.co.uk** to it now, ogbot.co.uk on switch day. Workers Paid stays the fallback.
- **Running Lovable now costs ~19 credits a week** (database ~15). Keep it alive until switch day.

### The Boss's clicks for beta (each value straight into the dashboard or site.env, never chat)

1. **Cloudflare → Zero Trust → Networks → Tunnels → Create a tunnel** (Cloudflared), name `og-bot-intel`. Copy the
   token from the install command it shows (the long text after `install`). Then **Public hostname**: subdomain `beta`,
   domain `ogbot.co.uk`, service `HTTP` `127.0.0.1:8787`. Save.
2. **On the Intel:** download and double-click `INSTALL-OG-SITE.bat` (tools/site-server in the repo). It installs Node,
   the site server and the tunnel (paste the token when asked), and opens `site.env` in Notepad.
3. **site.env** (Notepad, step 2), these values:
   `SUPABASE_SERVICE_ROLE_KEY` = the hub's secret key (OGSTREAMZ hub → Project settings → API keys), `OG_HUB_SERVICE_KEY`
   (same value), and copies of Lovable's: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENTS_LIVE_WEBHOOK_SECRET`,
   `SIGNALS_BOT_TOKEN`, `SIGNALS_CHANNEL_ID`, `OG_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_CREDENTIAL_KEY`,
   `SUNO_API_KEY`, `METAAPI_TOKEN`, `METAAPI_ACCOUNT_ID`, `METAAPI_REGION`, `VAULT_LINK_SECRET`, `OG_BOT_REMOTE_MINT_SECRET`,
   `OG_ENGINE_LOCAL_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`,
   `PERPLEXITY_API_KEY`, and the shared free AI keys (`FREE_GROQ_API_KEY`, `FREE_OPENROUTER_API_KEY`,
   `FREE_POLLINATIONS_API_KEY`, each with `_2`, `FREE_GEMINI_API_KEY_1`, `PAID_GEMINI_F196`). Beta must not answer the
   real Telegram or Stripe webhooks until switch day: they stay pointed at ogbot.co.uk. Nothing for GitHub: the build needs no secrets.

4. **Hub sign-in** (OGSTREAMZ hub → Authentication): **URL Configuration** → Redirect URLs, add `https://beta.ogbot.co.uk/**`
   (and `https://ogbot.co.uk/**`, `https://music.ogbot.co.uk/**` for switch day). Google is already on there.
   **Sign In / Providers** → "Allow anonymous sign-ins" is off (checked 2026-12-27): the website's guest tracks need it on.
   It is a setting for every app on the hub, so check the other apps' rules treat a guest as nobody first.

**Where it stands, 2026-12-27:** beta.ogbot.co.uk answers 530 (Cloudflare knows the address, nothing is running behind it), so
step 2 on the Intel is what's missing. The Intel build is published and current.

### Still Claude's (step 4, Lovable-only pieces to replace)

- [x] Lovable's AI gateway: gone from the code (checked 2026-12-27). `LOVABLE_API_KEY` is only the connector gateway's
  fallback now, unused once each service's own key is in `site.env`.
- [x] Google sign-in (2026-12-27): `src/integrations/supabase/hub-auth.ts`. A site built with `VITE_DB_SCHEMA=og_bot` (the
  Intel build) uses the hub's own Google sign-in; Lovable's site still uses Lovable's. New members' profiles come from
  `bootstrapUser`, so `ensure_member()` isn't needed in the browser.
- Login emails: on the hub Supabase sends them itself, so `src/routes/lovable/email` is simply unused there. Needs Resend's
  SMTP details in the hub's dashboard (the Boss's click below); until then Supabase's own sender allows only a few an hour.
- The cron jobs in Lovable's database (pg_cron → site routes) → the Intel engine, Cloudflare cron as the fallback.
- Song files in Lovable's storage → R2.

## Boss's to-do

Things only the Boss can do. Claudes: remind the Boss when work is waiting
on one of these, and tick it off here once done.

- [x] ~~Where OG B0T's database lives~~: **decided 2026-11-18: the
      OGSTREAMZ hub, on the free plan**, beside the vault and the other apps,
      so they share API keys and secrets ("when the time is right"). Then
      the list under "For steps 3 to 5" below, A to G.
- [ ] **Hosting (open, 2026-11-18):** Workers Paid ($5 a month), or a free
      route (see "Hosting without Workers Paid" in the 2026-11-18 notes).

- [x] ~~Add the hub database secret in GitHub~~: no longer needed. The
      structure was applied through the database connection on 2026-10-31. The
      secret only matters for the workflow's `verify` and `rollback`.
- [x] ~~**After the apply:** in the OGSTREAMZ dashboard, go to Settings → API →
      Exposed schemas and add `og_bot`~~: done (checked 2026-11-03).
- [ ] **dev.b055 PIN:** in the OGSTREAMZ dashboard, open the Vault (Database →
      Vault, or Integrations → Vault), add a secret named `dev_b055_pin` with
      the 4-digit PIN. Every app's dev.b055 sign-in checks it there.
- [x] ~~Decide about the restored OG-BOT database project~~: paused on
      2026-10-31 (the Boss's call). OGSTREAMZ is the only active project.

### For steps 3 to 5 (the Boss's list, written 2026-11-01)

The Boss wants off Lovable mainly so database changes stop going through
paid Lovable migration prompts. The partner's Claude does the takeover (the
Boss's call). Keys and passwords never go in chat: each goes straight into
the dashboard named.

**A. Cloudflare (hosting)**

- [ ] **Workers Paid ($5 a month)**: Cloudflare → Workers & Pages → Plans.
      The free plan's CPU limit per request is far too small for the scanner
      and the learning loop (Lovable pays this today).
- [ ] **ogbot.co.uk on Cloudflare**: listed under Websites; if not, add the
      site and change the nameservers at the registrar.
- [ ] **API token**: My Profile → API Tokens → "Edit Cloudflare Workers"
      template, plus Zone → DNS → Edit for ogbot.co.uk.
- [ ] **GitHub secrets** (OG-BOT repo → Settings → Secrets and variables →
      Actions): `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, so every
      merge publishes itself.
- [ ] **Worker secrets** (Cloudflare → Workers & Pages → the Worker →
      Settings → Variables and Secrets), copied from Lovable's secrets page
      once the Worker exists. From the code: `SUPABASE_URL`,
      `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`, `OG_BOT_TOKEN`,
      `SIGNALS_BOT_TOKEN`, `SIGNALS_CHANNEL_ID`, `TELEGRAM_CREDENTIAL_KEY`,
      `TELEGRAM_WEBHOOK_SECRET`, `OG_BOT_REMOTE_MINT_SECRET`, `GEMINI_API_KEY`,
      `GROQ_API_KEY`, `GROQ_BACKUP_API_KEY`, `OPENROUTER_API_KEY`,
      `OPENROUTER_BACKUP_API_KEY`, `PERPLEXITY_API_KEY`, `METAAPI_TOKEN`,
      `METAAPI_ACCOUNT_ID`, `METAAPI_REGION`, `SUNO_API_KEY`,
      `STRIPE_SECRET_KEY`, the three `GOOGLE_OAUTH_*`, and the build values
      `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
      `VITE_SUPABASE_PROJECT_ID`, `VITE_STRIPE_PUBLISHABLE_KEY`. Check the
      list again against `process.env` / `import.meta.env` before asking.

**B. The hub database**

- [x] ~~**Expose `og_bot`** (the item above)~~: done.
- [ ] **Hub secret key**: OGSTREAMZ → Settings → API → secret (service role)
      key, into the Worker secrets.
- [ ] **A quiet half hour for switch day** (final data copy behind a short
      maintenance notice).

**C. Sign-in and login emails** (Lovable today: `cloud-auth-js`,
`src/routes/lovable/email`)

- [ ] **Google sign-in**: Google Cloud Console → the "OG Vault" OAuth client →
      add `https://ogbot.co.uk` to authorised origins and check the hub's
      callback is in the redirects (the vault likely added it). Supabase →
      Authentication → URL Configuration: add `https://ogbot.co.uk` and
      `https://beta.ogbot.co.uk`.
- [ ] **Apple sign-in: keep or drop?** Needs an Apple Developer account
      (£79 a year). Dropped, those members use email or Google.
- [ ] **Login emails**: a free Resend account with ogbot.co.uk as a sending
      domain (a Claude can add its DNS records with the token), then its SMTP
      details into Supabase → Authentication → Emails → SMTP.

**D. Payments**

- [ ] **Stripe**: today it's Lovable's managed payments (`stripe.server.ts`
      routes through the connector gateway, `VITE_PAYMENTS_CLIENT_TOKEN`).
      Check it's the Boss's own Stripe account, then a restricted secret key,
      a webhook to the new address, and the publishable key, into the Worker.

**E. Google Drive** (songs play from the Boss's Drive since #189, through
the connector gateway)

- [ ] **One Google sign-in for Drive**: the Boss signs in with the account
      that owns the songs and presses Allow once (a Claude gives the link);
      the three `GOOGLE_OAUTH_*` values go into the Worker. Without it songs
      stop playing off Lovable.

**F. Song and lyric functions** (`supabase/functions`: suno-\*, song-url,
generate-lyrics, lyric-video, og-interview, reveal-variation,
unlock-full-song, admin-reprocess)

- [ ] **Their secrets in the hub**: Supabase → OGSTREAMZ → Edge Functions →
      Secrets: the Gemini keys, `SUNO_API_KEY`, `OG_BOT_TOKEN`,
      `TELEGRAM_API_KEY` if still used, `OG_BOT_SITE_URL`.

**G. After switch day**

- [ ] **Keep Lovable a week as a safety net**, then downgrade it.

**Note on cost:** the hub is on Supabase's free plan. OG B0T's minute jobs
should fit; if the hub hits its limits, Supabase Pro is $25 a month.

### Notes from 2026-11-18 (the Boss's Claude now leads this)

The Boss, 2026-11-18: "We need to migrate this cloud over to my own
supabase/cloudflare/git so we don't rely on Lovable … This will be main
Claude. Let's take the notes and we handle it together later. Add to our
to-do list when I ask." So the Boss's Claude takes steps 3–5 over from the
partner's Claude (nothing of theirs had been pushed for it), and nothing is
started or added to the to-do list until the Boss asks.

Why now: on 2026-11-17 the Lovable credits ran out and the live database
stopped answering (every bot and the signals went quiet for hours) until
the Boss topped up. That dependency is what the move removes.

What to change in the plan above when it starts:

- **The hub's free plan (the Boss's call, 2026-11-18)**, shared with the
  vault and the others so API keys are shared. The Claude's note: the
  signal scan, the watcher and high-frequency mode (steps every 10 seconds)
  hit the database much harder than 2026-11-01's estimate, and the free
  plan's small shared machine serves every app. So before the move: cut
  OG B0T's database calls per minute (fewer HFT reads and writes, the
  lab's scorecards saved every few minutes, not every minute), keep song
  files on R2, and watch the hub's usage page the first week. If it
  struggles, Pro ($25 a month) is one click.
- **Hosting without Workers Paid (the Boss asked, 2026-11-18).** Workers
  Free gives 10 ms of CPU and 50 outside calls per request: the site's
  pages fit, the minute jobs (the scan reads ~40 charts a run) don't. Free
  routes: (a) the site on Workers Free and the minute jobs and Telegram
  webhooks as hub Edge Functions (free plan: 500,000 runs a month; the
  minute jobs use about 260,000), which is the house rule's direction but a
  big port of the scan, tracker and bots to Deno; or (b) the whole app as
  a Node server on an always-free cloud machine (e.g. Oracle Cloud's
  always-free tier), Cloudflare free in front for the domain, no limits
  but a machine to look after. Workers Paid is the least work.
- **Step 2 is out of date.** The `og_bot` schema was built from the
  migrations up to 2026-11-01; everything since has to be applied (run
  `supabase/hub/verify_migrations.sql`, then the missing files one at a
  time, never `supabase db push`).
- **Workers Paid ($5 a month) is a must, not a nice-to-have.** The live
  server is already hitting limits on time and outside calls per request
  (the purge cut off in the Telegram tap, the HFT lab's price fetches
  refused or rate-limited), and a bigger allowance is part of the fix.
- **Keep the minute jobs on pg_cron** in the new database, calling the
  Worker, as today (not Cloudflare cron triggers): the routes, tokens and
  timings stay the same.
- **Song files (about 2 GB) to Cloudflare R2**, as planned.
- The Boss's part is about 30 minutes of clicks (section A–E above); the
  Claude does the code, the data, testing on beta and the switch.

### What the other projects show (checked by the Boss's Claude, 2026-11-01)

- **og-booking-portal** is the model: Cloudflare Pages connected to GitHub
  (push to `main` deploys, PRs get previews), `wrangler.toml` holds the
  plain variables and the dashboard holds the secrets, CI type-checks,
  tests, builds and applies every migration to a throwaway Postgres. Its
  data is in the hub's `og_booking` schema; new migrations go in
  `supabase/migrations/` and are applied to the hub one file at a time
  (Claude through the Supabase connection, or the SQL editor), never
  `supabase db push` (the hub carries other apps' history).
- **OG-VAULT-REACT** is halfway: data in the hub's `public` schema, but still
  hosted by Lovable (vault.ogstreamz.co.uk is a Cloudflare Worker proxy in
  front of the Lovable app). It's TanStack Start like OG B0T.
- **So OG B0T needs Cloudflare Workers, not Pages** (server functions, minute
  jobs); the Lovable preset already builds for Cloudflare with Nitro.
- **Lovable pieces still in use** (beyond step 1's connector gateway):
  Lovable payments for Stripe, `cloud-auth-js` sign-in, the Lovable email
  hook, `src/integrations/lovable`, `lovable-error-reporting.ts`, and
  `LOVABLE_API_KEY` in the edge functions.

## Step 1 · Own keys for connected services (done in PR #164)

Today Telegram, Google Drive, Google Sheets and Stripe calls can go through
Lovable's connector gateway (`connector-gateway.lovable.dev`, using
`LOVABLE_API_KEY`). `src/lib/connectors.server.ts` now sends each call
straight to the real service when that service's own key is set, and through
the gateway otherwise.

| Service               | Own key(s)                                                                                                       | Status today                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Telegram (main bot)   | `OG_BOT_TOKEN`                                                                                                   | Already set: the main helper already used it. Now every caller uses it. |
| Google Drive + Sheets | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` (the Boss's Google account) | New. Until they're set, the gateway is used.                            |
| Stripe                | `STRIPE_SECRET_KEY` (+ `STRIPE_WEBHOOK_SECRET`)                                                                  | Already supported by `stripe.server.ts`.                                |

**Telegram webhook.** It used to accept only a secret derived from Lovable's
`TELEGRAM_API_KEY`. It now accepts that one, one derived from `OG_BOT_TOKEN`,
or `TELEGRAM_WEBHOOK_SECRET`, so it keeps working once Lovable's key is gone.
Pressing **Re-register webhook** registers the first one available.

**Google keys.** Create these in Google Cloud for the Boss's account:

1. Create an OAuth client of type "Web application".
2. Use the OAuth Playground with your own credentials. Select the scopes
   `https://www.googleapis.com/auth/drive` and
   `https://www.googleapis.com/auth/spreadsheets`, then exchange for a
   refresh token.
3. Set the consent screen to "In production". In "Testing", refresh tokens
   expire after 7 days.

The files stay in the same Drive (the Boss's), so nothing moves.

**Stripe caution.** If Lovable's payments connector is not the Boss's own
Stripe account, switching to `STRIPE_SECRET_KEY` points at a different
account. Existing customers, subscriptions and webhooks would not be there.
Check that in the Stripe dashboard before setting it. Webhooks then need an
endpoint in the Boss's account with its signing secret in
`STRIPE_WEBHOOK_SECRET`.

**Undo:** remove the own key. That service goes back through the gateway.

## Step 2 · OG B0T's database inside the OGSTREAMZ hub (prepared in PR #165)

The Boss chose to keep OG B0T in the OGSTREAMZ hub, as its own `og_bot`
schema next to `og_booking` and `padel` (free plan, shared). Files and
details are in `supabase/hub/README.md`.

**Findings:**

- **Database size.** OG B0T's tables are 11 MB (the hub is 15 MB of 500 MB),
  and it has 108 members.
- **Shared accounts.** The only accounts already in the hub are the two
  D.EV emails, as expected.
- **Files.** Stored files total 1.95 GB, almost all of it song files. That's
  more than the hub's 1 GB, so song files go to Cloudflare R2 (hub rule 7).
- **Repo history.** `supabase/migrations` was incomplete: Lovable changed the
  live database directly. `supabase/hub/01_drift_from_live.sql` records those
  changes, and the result was checked object by object against live.
- **Sign-ups.** OG B0T's sign-up trigger only acts on users tagged
  `app = og_bot`. Google and self sign-ups call `og_bot.ensure_member()` after
  sign-in.

**To apply:**

1. Add the GitHub secret `OG_BOT_HUB_DB_URL`.
2. Set `supabase/hub/request.json` to `apply` and merge.
3. Add `og_bot` to the hub's exposed schemas.

Nothing live uses it until step 5.

**Undo:** the `rollback` action (`og_bot_rollback.sql`).

## Step 3 · Cloudflare Workers hosting, tested on beta.ogbot.co.uk

The build already uses Lovable's Vite preset, which targets Cloudflare.

1. Replace `@lovable.dev/vite-tanstack-config` with the plain plugins it
   wraps (TanStack Start, React, Tailwind, tsconfig paths, Nitro with
   Cloudflare). Lovable's MCP plugin is kept only while on Lovable.
2. Add `wrangler.jsonc` and a GitHub Action that deploys `lovable-sync` to a
   Worker on `beta.ogbot.co.uk`. Secrets go in the Worker's settings.
3. Point beta at the new database from step 2 and test everything there.
   Live stays on Lovable.

**Undo:** delete the Worker and its DNS record.

## Step 4 · Own sign-in and login emails

1. **Google and Apple sign-in.** Today they use Lovable's `cloud-auth-js`.
   Move them to the database's own OAuth: the shared "OG Vault" Google client
   for Google, and an Apple Developer account (paid yearly) for Apple. Add the
   site's URL to the allowed redirects.
2. **Login emails.** Today `src/routes/lovable/email` is Lovable's email
   hook. Move to the database's built-in auth emails sent through a free SMTP
   provider (for example, Resend's free tier), with the same templates.
3. Both are behind a switch, tested on beta first.

**Undo:** switch back to the Lovable path.

## Step 5 · Data copy and the switch

**Verification:** `docs/migrations-checklist.md` lists every migration and
the switch-day checks; `supabase/hub/verify_migrations.sql` (read only)
returns whatever the hub is missing. Last result: 2026-11-01, all 530
objects from the 215 migrations and the recorded drift are in `og_bot`
(no rows). Run it again, on the hub and on Lovable Cloud, on switch day.

1. Freeze writes briefly, with a maintenance notice.
2. Copy data in one go, table by table, from Lovable Cloud into the new
   project. Copy storage files too.
3. **Passwords.** Accounts keep their bcrypt hashes in `auth.users`. If the
   copy can read `encrypted_password`, passwords carry over unchanged. Test
   this first with a dummy account: create it on Lovable, copy it, sign in on
   beta with the same password. If hashes can't be read, members get a
   "set your password" email, and Google sign-in members are unaffected.
4. Point the domain at the Worker. Re-register the Telegram webhook, and the
   Stripe and Suno callback URLs if they changed.

**Undo:** point the domain back at Lovable. Lovable's database is left
untouched, so writes made after the switch would need copying back.
