# SUB APPS

Standalone apps made from parts of OG B0T. Each one gets its own Google Play and App Store listing and
its own web address (`<name>.ogbot.co.uk`), while running on OG B0T's accounts, coins and tracks.

| App | Folder | Android package | iOS bundle | Web | Status |
|---|---|---|---|---|---|
| OG B0T Roast Tracks | `roast-tracks/` | `og.bot.roasttracks` | `uk.co.ogbot.roasttracks` | roasttracks.ogbot.co.uk | Built; web address waits on one approval (see roast-tracks/README.md) |
| 0G B0T - Di55 TRACKZ | `og-music/` | `og.bot.music` | none yet | music.ogbot.co.uk | Website + Android app (see og-music/README.md) |
| Ask OG B0T | `og-forum/` | `og.bot.forum` | none yet | ogbot.co.uk/messenger | Android app, not sent to Google (see og-forum/README.md) |
| OG B0T Battle Zone | `battle-zone/` | `og.bot.battlezone` | none yet | ogbot.co.uk/battle-zone | Built on a branch, not live, not sent to Google (see battle-zone/README.md) |
| OG B0T Signals | `og-signals/` | none (web only) | none (web only) | signals.ogbot.co.uk | Website + installable web app; accounts move to the hub as they sign in (see og-signals/README.md) |

## Open an app in Android Studio

1. Once, at the top of the repo: `npm install` (the apps use the repo's own `node_modules`).
2. Android Studio → **File → Open** → `OG-BOT/SUB-APPS/<app>/android` (for Roast Tracks:
   `OG-BOT/SUB-APPS/roast-tracks/android`). Let Gradle sync, then Run, or
   **Build → Generate Signed App Bundle** for Google Play.
3. iOS (on a Mac): Xcode → **File → Open** → `OG-BOT/SUB-APPS/<app>/ios/App/App.xcodeproj`.

After changing an app's `capacitor.config.ts`, run `npx cap sync` inside its folder
(`cd SUB-APPS/roast-tracks && npx cap sync`).

## How a sub app works

Each phone app is a thin native shell, like the OG B0T app: it opens the live website, so publishing
the website updates every app with no store review. What makes it a different app is **sub app mode**
on the website (`src/sub-apps/`). The site switches into it when:

- the phone app opens it (its web view adds `OGSubApp/<id>` to the browser's user agent),
- the page is opened on the app's own address (`roasttracks.ogbot.co.uk`), or
- someone previews it: add `?subapp=<id>` to any ogbot.co.uk page (it stays on for that browser
  session; `?subapp=off` ends it). Try `https://ogbot.co.uk/welcome?subapp=roast-tracks`.

In sub app mode only the app's own pages open (anything else goes to its start page), OG B0T's header,
menus and extras are swapped for the app's own, and its feature switches apply. **ogbot.co.uk itself
never changes.**

## What's in each app's folder

```
SUB-APPS/<id>/
  app.json             name, ids, web address (must match src/sub-apps/registry.ts; a test checks)
  capacitor.config.ts  the native shell: app id, start page, the OGSubApp/<id> tag
  package.json         the Capacitor packages it uses (installed at the repo root)
  www/                 the offline page (shown only when the phone can't reach the site)
  android/             the Android Studio project
  ios/                 the Xcode project
  store/               store listing text, settings for every Play Console / App Store tab,
                       screenshots, and guide.html (the same guide, also in OG VAULT)
```

## In OG VAULT (dev mode → Admin Apps → OG HUB → OG B0T → OG BOT STUDIO → SUB APPS → `<app>`)

```
<APP>
  APP REPOS
    WEBAPP     link to the OG-BOT repo (the web app is the site itself, in sub app mode)
    IOS        <id>-ios.zip (ready to build on a Mac) + a link to the source on GitHub
    ANDROID    <id>-android.zip (ready to build) + a link to the source on GitHub
  MEDIA
    Promo videos (short)   9:16
    Promo videos (long)    16:9
    Store screenshots
  Set-up guide             store listing and every Play Console / App Store setting
```

**The ready-to-build zips are made on every publish** (`scripts/sub-apps/pack.mjs`, run by the
`sub-app-packages` step in `vite.config.ts`) and served at
`https://ogbot.co.uk/sub-apps/<id>/repos/<id>-android.zip` and `…-ios.zip`, which is where OG VAULT's
links point, so a download always matches the code. Each zip holds the project plus just the Capacitor
libraries it needs, with the paths pointing inside the zip: unzip and build, no `npm install`.
To make them locally: `node scripts/sub-apps/pack.mjs` (writes `dist-sub-apps/`).

## Accounts

Sub apps that run on ogbot.co.uk (like Roast Tracks) use OG B0T's accounts as they are. An app on the
OGSTREAMZ hub signs people in through `ogstreamz-auth-bridge`, so OG B0T members can use the same login
there too (`hub/auth-bridge.md`).

## Add a new sub app

1. Add it to `src/sub-apps/registry.ts` (name, ids, web address, pages, feature switches).
2. Copy `roast-tracks/` to `SUB-APPS/<new-id>/`, then in the copy: update `app.json` and
   `capacitor.config.ts`; delete `android/` and `ios/` and run `npx cap add android` and
   `npx cap add ios`; copy the main app's Gradle files as described in roast-tracks/README.md.
3. Add any switches the pages need (look for `useSubApp()` in `src/components/library/`).
4. Run `npx vitest run src/sub-apps` (checks the folder matches the registry).
5. Its web address: one row in the hub (see roast-tracks/README.md, "Web address").

Later the same apps are to be offered inside CoDUB when Co-Devs make apps (the Boss, 2026-12-02);
the registry and this folder layout are built so CoDUB can read them.
