# Bots tab: plan (BOTS-1, 28 Dec 2026)

**One source of truth.** The page `/bots` on ogbot.co.uk is the bots screen. OG Messenger's Bots tab shows that same page, as its
Control and F0RUM tabs do. Same server functions, same table, so there is no second copy to keep in step. It keeps ogbot.co.uk's own sign-in.

| Part | How |
|---|---|
| See | OG B0T, OG Trade Bot, every worker bot, and the bots other apps run (CoDUB, PRINTME3D). Live check with Telegram |
| Manage | Name, job, instructions, on/off, groups, Telegram "about" texts, reconnect, a test message to your own chat only |
| Add | Existing `saveFleetBot`: the token is typed by the owner and stored encrypted |
| Remove | Type the bot's name; the server checks it, disconnects it, takes it out of its groups and deletes the row |
| Backup | Settings as a file. Tokens left out, or encrypted (AES-256-GCM, PBKDF2) with a passphrase of 12+ characters. Encrypted on the server: tokens never reach the browser |
| Restore | Preview first, then apply. Matches bots by Telegram's own bot number. Trading settings are in the file to read, never restored here |
| Rights | `site_content` row `telegram.bot_admins`: numeric Telegram IDs only. Checked on the server. @names give nothing. Includes Copy Trader B0T's trading buttons (settings, test, manual, close; owner's yes 28 Dec 2026). The PC, purge and members' keys stay with the Boss |
| Systems | `src/lib/og-systems.ts`, the same list as shared-notes `SYSTEMS.md` |

No new table, so no Lovable migration. Not covered by the backup: OG B0T's and the OG Trade Bot's tokens (server settings) and the bots
other apps run. The page says so.

NOTIFY-1's two PC bots are listed as "planned". Their tokens stay on their own PC, so they'd show as bots run elsewhere.

**Gemini notes (28 Dec 2026):** none existed, so the owner had them started in the private Gemini Notebook. Its advice was checked against
this code and Telegram's pages. Built 28 Dec on `claude/bot-hub` (owner: "Build them"), not published yet:

1. The card uses the 15-minute check's own rule (`webhookProblem`): wrong address, missing types, recent failed deliveries, a queue.
2. `removeBot` makes the bot leave every managed group, names any it couldn't leave, and reads the groups before disconnecting anything.
3. The card shows Telegram's two group settings from `getMe`. Read only; switches could come later with `setMySettings` (Bot API 10.5).

Skipped: new webhook secret per token (a leaked token doesn't reveal it), default admin rights, command menus for every bot.
