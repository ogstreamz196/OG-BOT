# OG B0T Signals (OG Signals)

The Boss, 2026-12-04: "clone my og signal app and everything into a new app just like the track app.
Follow exact same rules and flow so all changes and everything comes from my main project."

| | |
|---|---|
| Web address | https://signals.ogbot.co.uk |
| Preview on the main site | https://ogbot.co.uk/welcome?subapp=og-signals (`?subapp=off` ends it) |
| Installs as | a web app (Add to Home Screen / Install app), its own name and icon: `public/manifests/og-signals.webmanifest` |
| Store apps | none (the Boss chose "Website + installable web app"). Trading stays off the phone stores (native-policy.ts) |
| Registry entry | `OG_SIGNALS` in `src/sub-apps/registry.ts` |

## What it is

The same website as ogbot.co.uk in sub app mode, like Roast Tracks. It opens only the signals pages:
`/signals`, `/copy` (Copy Trader B0T), `/copier` (OG SIGNAL BOT and its ready zip), `/store` (PRO, tokens),
`/buy-coins`, the account pages and sign-in. Everything else goes to `/signals`. So every change made to
those pages on OG B0T is in OG Signals the moment it's published: there's nothing to copy across.

## Accounts

- The same OG B0T accounts sign in (old members and new).
- Each sign-in and each new account is also sent to the OGSTREAMZ hub's auth bridge
  (`src/sub-apps/hub-move.ts`, `SUB-APPS/hub/auth-bridge.md`), which makes the same account in the hub's
  database the first time. Members move over by themselves; nobody is bulk copied.
- Phase 2 (planned, see `docs/claude-sync-log.md` handover): the hub becomes OG Signals' own database, with
  a Cloudflare / hub backup copy of every change and sync when the main server is back online.

## Turn the address on (the Boss, once, no credits)

Lovable → Project settings → Domains → Connect domain → `signals.ogbot.co.uk` → follow the DNS step it
shows (a grey-cloud A record and the `_lovable.signals` TXT in Cloudflare). Don't set a primary
domain: with one, Lovable redirects every other address to it and the app mode is lost (same as the track
app's address). Until then, use the preview link above.
