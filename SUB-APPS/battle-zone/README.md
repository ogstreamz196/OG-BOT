# OG B0T Battle Zone (`og.bot.battlezone`)

You against OG B0T, clean, in a room of its own. It opens https://ogbot.co.uk/battle-zone with the `OGSubApp/battle-zone` tag.
Registry entry: `BATTLE_ZONE` in `src/sub-apps/registry.ts`. Preview on the site with `?subapp=battle-zone`. The 0G F0RUM is separate
and unchanged: it can't go on Google Play as it is.

**Nothing has been sent to Google, and nothing here is live.** Ask the Boss before any upload, database step or publish.

## The safety parts

| What | Where |
|---|---|
| 18+ only, checked on the server from the account; guests can't read or post | `standing` in `src/lib/battle-zone.server.ts`, `AdultsGate` |
| Rules agreed before the first message (asked again when `ZONE_RULES_VERSION` changes) | `joinZone`, terms page |
| Every message, OG B0T's too, checked before it is saved. No clear yes = not posted | `checkText`, `postLine` |
| OG B0T is the only target; he only cusses back players who turned that on | `zonePrompt`, `target_ok` |
| Report a message or player, block a player, from the message | `BattleZone.tsx`, `reportLine` |
| Three different reporters hide a line until staff have looked | `ZONE_HIDE_AFTER` |
| Staff queue at `/admin/battle-zone`: keep, remove, 7 days out, ban. Telegram alert, chased hourly | `ZoneReports.tsx`, `chaseZoneReports` |
| No O.G CA$H is earned here | nothing in `battle-zone.server.ts` touches a balance |

The check is a word list plus a free AI. It will miss things sometimes: that's what reports are for. When no free AI answers, nobody
can post until one does.

## The diss track

OG B0T asks for a name first, then keeps clean notes about what the player says about themselves (they can see and delete each one).
He offers a diss track from them: it opens the music pages inside this app, filled in, with the name locked to the player's own. The
words are checked before anything is charged (`checkTrack`). Clean, private, paid with O.G CA$H they already have. There is no top-up:
selling O.G CA$H in an Android app needs Google Play billing, which this app doesn't have.

## Before it can open

1. The database step: `database/live.sql` on the live site's database (the hub's copy is `supabase/hub/15_battle_zone.sql`).
2. The website published from a branch that has this code. Until both are done, the room says "Opening soon".
3. Someone who answers reports within 24 hours, every day.

After step 1, regenerate the database types and add the `zone_` tables to `BACKUP_TABLES` in `src/lib/hub-backup.ts`.

## The Android app

- Android Studio: **File → Open** → `SUB-APPS/battle-zone/android`, or `gradlew bundleRelease` (Java 21).
- Signing: `BATTLE_ZONE_SIGNING`, the same way as OG Music (see its README). No key exists yet, and it never goes in the repo.
- It asks for one permission, internet, and has no purchase library.
- Icons: `store/make-icons.mjs` draws them all from one drawing. `battle.ogbot.co.uk` is reserved, not connected.
