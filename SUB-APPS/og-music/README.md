# 0G B0T - Di55 TRACKZ (music.ogbot.co.uk)

The main site's music hub on its own address, exactly as on ogbot.co.uk (clean PG, 18+; no nasheeds since 2027-01-01).
An installable web app, and an Android app (`og.bot.music`, "Di55 TRACKZ") that opens it. No iOS app yet.
Registry entry: `OG_MUSIC` in `src/sub-apps/registry.ts`.
Preview on any address with `?subapp=og-music` (`?subapp=off` ends it).

## The front page and its characters

- The gallery's people are in `src/content/characters.ts`; pictures are `src/assets/characters/<id>.webp` (3:4, under 90 KB).
  Add a new film's character there and nowhere else. The portraits come from GPD4: `youtube/characters/cast.py`.
- The button says "Make a track", not "free": website guests pay by card before a track is made.

## Connect the address (the Boss, once)

1. Lovable → OG BOT project → Settings → Domains → add `music.ogbot.co.uk` (never set a primary domain).
2. Cloudflare → ogbot.co.uk → DNS: an **A** record `music` → `185.158.133.1`, **DNS only (grey cloud)**,
   plus the `_lovable.music` TXT record Lovable shows.
3. A Claude then checks https://music.ogbot.co.uk/welcome answers 200 and sets `MUSIC_APP_LIVE = true`:
   from then on, opening Music (`/library`) on ogbot.co.uk goes to music.ogbot.co.uk (never in the phone app).

Signing in is per address (like signals.ogbot.co.uk): members sign in once on music.ogbot.co.uk.

## The Android app

- Android Studio: **File → Open** → `SUB-APPS/og-music/android`. It opens https://music.ogbot.co.uk/library with the
  `OGSubApp/og-music` tag, so publishing the website updates the app. In the app it has its own header and
  the Create, Coins and Account tabs; on the web it keeps the main site's look.
- Icons and the Play banner: `scripts/sub-apps/music-icons.mjs` draws them all (OG BOT on a record), themed icon included. Never edit one by hand.
- Version 1.0.1 (2). Raise `versionCode` in `android/app/build.gradle` and `app.json` for every upload.
- Signed release: set `OG_MUSIC_SIGNING` to a properties file (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`)
  and run `gradlew bundleRelease`. The upload key is kept on the Boss's Intel PC, never in the repo.
- Foul Mouth, the savage slider and "Language in your songs" are under **Account → Settings → Preferences**.
- Vault, trading and card checkout stay out of the app (`src/lib/native-policy.ts`).

## Buying in the app

Google Play sells it, RevenueCat reports it, and the server credits it after asking RevenueCat itself
(`src/lib/store-purchases.server.ts`), never on the phone's word. Each purchase counts once.

| Google Play product | What | Price |
|---|---|---|
| `coins_50`, `coins_100`, `coins_240`, `coins_600` | O.G CA$H packs | £4.99, £9.99, £19.99, £39.99 |
| `og_vip_monthly` (base plan `ogvipregular`) | OG B0T PRO monthly | £4.99 |
| `og_vip_yearly` (base plan `ogvipyearly`) | OG B0T PRO yearly | £50 |

Still the Boss's to add: the Google service-account file in RevenueCat, and `REVENUECAT_WEBHOOK_AUTH` (the webhook
`/api/public/revenuecat` refuses everything until it's set; without it, purchases sync when the app is opened).
A refund ends PRO but doesn't take O.G CA$H back.
