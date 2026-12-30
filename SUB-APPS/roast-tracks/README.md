# OG B0T Diss Tracks

> **Merged into Di55 TRACKZ (the Boss, 2026-12-30: "rename roast tracks to diss tracks merge it all").** Diss Tracks (was
> Roast Tracks) isn't a separate app any more: `mergedInto: "og-music"` in `src/sub-apps/registry.ts` makes its web address,
> phone tag and `?subapp=roast-tracks` preview all open Di55 TRACKZ. Don't list `og.bot.roasttracks` on any store: Google Play
> would very likely refuse it as a second copy of the same app. The folder and code names keep the old spelling. Its "PG still insults"
> style didn't move over: Di55 TRACKZ's PG is clean, as its store listing says. The rest of this file is kept for reference.

OG B0T's Music hub as its own app: type who it's for, pick a style, and OG B0T writes and sings the
whole track. Same accounts, coins and tracks as OG B0T.

What's different from the Music hub on ogbot.co.uk (the website itself is unchanged):

- **No Nasheed** anywhere (the style is left out of the Create wizard and the studio).
- **PG still insults, it just never swears.** OG B0T's own PG is fully clean; Diss Tracks' PG
  writes savage, personal insults with zero swearing (the lyrics writer gets `pgStyle: "insults"`,
  `supabase/functions/generate-lyrics`). **18+ is exactly the same** as OG B0T's.
- Its own landing page, header and tabs (Create, Coins, Account). Only the Music hub, store,
  account, terms and privacy pages open; everything else goes back to the start page.
- No OG B0T background music or "install OG B0T" prompt.

| | |
|---|---|
| Store name | OG B0T Diss Tracks |
| Home-screen name | Diss Tracks |
| Android package | `og.bot.roasttracks` |
| iOS bundle id | `uk.co.ogbot.roasttracks` |
| Start page | https://ogbot.co.uk/library (the app adds `OGSubApp/roast-tracks` to its user agent) |
| Web address | https://roasttracks.ogbot.co.uk (see "Web address" below) |
| Preview in a browser | https://ogbot.co.uk/welcome?subapp=roast-tracks (`?subapp=off` to leave) |
| Version | 1.0.0 (versionCode 1) |

## Android Studio

1. At the top of OG-BOT: `npm install`.
2. Android Studio → **File → Open** → `OG-BOT/SUB-APPS/roast-tracks/android`.
3. Run on a phone, or **Build → Generate Signed App Bundle** → Android App Bundle → create a new
   keystore just for Diss Tracks (keep it and its passwords safe: every future update needs the
   same key) → release → the `.aab` goes in Google Play.

Built and checked on 2026-12-02 (compileSdk 37, targetSdk 36, min 24): `assembleDebug` and
`bundleRelease` both succeed. The Gradle files are the main OG B0T app's, with this app's id
(`android/app/build.gradle`: `applicationId`, `namespace`, `versionCode`, `versionName`; bump
`versionCode` by 1 for every Play upload).

## Xcode (Mac)

Xcode → **File → Open** → `OG-BOT/SUB-APPS/roast-tracks/ios/App/App.xcodeproj` → Signing &
Capabilities: your team → Product → Archive.

## Things to set up before publishing

1. **In-app purchases.** The app is its own store listing, so it needs its own RevenueCat app
   (Google Play and App Store products for coins and PRO). Put the two public SDK keys in
   `src/sub-apps/registry.ts` (`revenuecat.android`, `revenuecat.ios`). Until then the Coins tab
   shows the store's "not available yet" message and nothing can be bought in the app. People can
   still use the coins on their account.
2. **Report and block (done 2026-12-16).** Every track has a 🚩 Report button, on the shared track page and on
   the track's own page in the library (`src/components/track/ReportTrackButton.tsx`, `src/lib/track-report*.ts`).
   Reasons: hate, bullying a real person, threats, sexual, a child, illegal, spam, other, plus a note. Someone
   else's report hides the track from everyone at once (`is_public` off) and can block its maker for the
   reporter (their tracks then don't play for them, with an Unblock button); the maker's own report (a bad AI
   result) is just recorded. Every report reaches the Boss on Telegram ("act within 24 hours"). Signed-out
   listeners report by email. Sign-up now needs the "I agree to the Terms" tick (zero tolerance for
   objectionable content), and 18+ in the Create wizard asks once that the user is 18 or over.
3. **Google sign-in** is hidden inside the phone apps (as in the OG B0T app). Email and username
   sign-in work. Google stays on the website.
4. **Icon and feature graphic.** It currently uses the OG B0T app's icon. A Diss Tracks icon
   (512×512) and feature graphic (1024×500) are needed for the listing.

## Web address

**Without CoDUB (the Boss, 2026-12-03: "you don't need to rely on CoDUB for that"; he'll copy this sub app
system onto CoDUB himself later).** ogbot.co.uk itself is a Lovable custom domain (A 185.158.133.1, DNS only),
while `*.ogbot.co.uk` is proxied by Cloudflare to the `codub-apps` worker. A sub app's own address skips that
worker when it has its own DNS-only record: in Lovable, Project settings → Domains → add
`roasttracks.ogbot.co.uk` (Lovable shows a TXT record); in Cloudflare DNS for ogbot.co.uk add that TXT and an
A record `roasttracks` → `185.158.133.1` with the proxy **off** (grey cloud). The site already recognises the
address (`src/sub-apps/detect.ts`, `host`). Neither step can be done from a Claude session (no DNS or Lovable
domain tool); both cost no Lovable credits. The store apps don't need the address: they load ogbot.co.uk.

**Live since 2026-12-03.** The Lovable project must have **no primary domain** (Settings → Domains →
⋯ → unset primary). With one set, Lovable redirects every other address, roasttracks too, to it, and
the page opens as plain OG B0T. Side effect: www.ogbot.co.uk and og-bot.lovable.app serve the site
directly instead of redirecting.

The older route, kept for reference:

`roasttracks.ogbot.co.uk` is served by the `codub-apps` Cloudflare worker, which already answers every
`*.ogbot.co.uk` address and can forward one to another site. It asks CoDUB's `codub-api`
(`?action=app_site&slug=…`), which today only knows CoDUB kids' apps. The hub table
`public.hub_subdomains` now has the row `roasttracks → https://ogbot.co.uk/`; `codub-api` needs a
three-line fallback to read it (`SUB-APPS/hub/codub-api-subdomains.md`). That change is in the CoDUB
repo, which needs the Boss's OK to open. Once it's in, the address works by itself, and every future
sub app only needs a row in that table.

Store listing text and every setting: `store/LISTING.md` (also `store/guide.html`, and in OG VAULT).

## Look and the Create wizard (2026-12-03)

- **Same look as ogbot.co.uk.** The home page's wallpaper (blobs, glow, embers; on wide screens the
  tilted side art, here only the track, cuss battle and coins art) sits behind every screen, and the
  OG B0T master logo fades into it at the top of the start page with the home page's light sweep.
  The header shows the OG B0T mascot with "Diss Tracks · by OG B0T". `src/sub-apps/SubAppTheme.tsx`.
- **One screen per step, nothing to scroll past.** OG B0T's wizard has 3 steps; Diss Tracks spreads
  the same settings over 5 (`SUB_APP_STEPS` in `CreateNowWizard.tsx`):
  1. Who's it for? (name and story)
  2. Pick the sound (styles)
  3. Who sings it? (voice and language)
  4. How savage? (PG or 18+, intensity, length)
  5. Ready to cook (vocals only and your own beat, the summary, Global/Private, create)

  Every setting is still there and still sent (a test checks both layouts show each one exactly
  once), and Next only lights up when that screen is done.

## What runs where (dependencies)

| Part | Runs on | Notes |
|---|---|---|
| Lyrics, song making, the finished-song callback, play/download links, full-song unlock | Edge Functions in OG B0T's database (`generate-lyrics`, `suno-generate`, `suno-callback`, `song-url`, `unlock-full-song`, `suno-cancel`) | Already off Lovable's servers. They move with the database. |
| Accounts, coins, tracks, styles | OG B0T's database | Shared with OG B0T. Hub apps sign in through `ogstreamz-auth-bridge`. |
| Title ideas, "improve my story", queue runner, prepay | Lovable server functions (`track-title`, `improve-description`, `song-queue`, `track-unlock`) | Small; next to move into a hub Edge Function named after the app, using the shared free AI keys. |
| Card payments (Stripe checkout and reconcile) | Lovable server functions (`payments.functions.ts`, `guest-track.functions.ts`) | Large and holds the Stripe secret. Moves last, one function at a time, with the secret entered in the hub by the Boss. |
