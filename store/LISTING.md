# OG BOT (`og.bot`): Google Play listing

**Draft, 2026-12-26. Nothing here has been typed into Play Console or sent to Google.**

## Why this exists

Google rejected the 9 October 2026 update under Misleading Claims: "Your app's installed icon or name differs from its
store listing" (evidence: app icon en-GB, launcher icon). The bundle that was sent had Capacitor's blue placeholder icon.

- **Fixed in version 13 (1.1.1):** the launcher icon is made from the store icon (`icon-512.png`), and the opening
  screen no longer shows the blue placeholder. Rebuild both with `scripts/brand/android-launcher-icon.py`.
- **Name:** use `OG BOT` in Play Console, the same as under the icon on the phone. The form still holds a draft called
  "OG BOT -Battle Zone + Music AI", which would be a second mismatch.
- **Text and pictures:** the old ones described the September app. Every line below was checked against the code.

## Listing

- **App name:** OG BOT
- **Short description:** Make AI songs about anyone, or take on OG B0T in a live cuss battle.
- **Category:** App, Music & Audio
- **Contact:** ogbot196@gmail.com, https://ogbot.co.uk
- **Graphics:** `icon-512.png` (already the draft's icon), `feature-graphic-1024x500.png`, `screenshots/` 1 to 6 in order.
  The screenshots are the live app's own signed-out screens at phone size, with a made-up song idea.

### Full description

Cuss the bot. Drop the diss. Or cook a hit.

MAKE A SONG ABOUT ANYONE
Tell OG B0T who it's for and what the story is, pick a sound, and it writes the lyrics and makes the track with AI vocals.
• Hip hop, rap, drill, trap, pop, R&B, Afrobeats, bhangra, lo-fi, drum & bass, nasheed and more. Mix styles together.
• Male, female, duo or mixed vocals
• Over 50 languages
• You choose the length, at the same price
• Cover art included
• Play your tracks in your library, download them, or share them

Six styles are free. OG B0T PRO opens the rest.

THE BATTLE ZONE
Trade cusses with OG B0T in a live room with other players. Good lines earn a little O.G CA$H, up to a daily limit. Report or block anyone who goes too far.

CHAT WITH OG B0T
Ask for advice, song ideas or a laugh, by typing or by voice message.

HEAR WHAT PEOPLE MADE
Play tracks from the community, with shuffle and repeat. When you make a song, choose whether to share it or keep it private.

CLEAN OR 18+
Pick PG for clean lyrics. 18+ has strong language, is for adults only and asks you to confirm your age.

O.G CA$H AND PRO
New members get some free O.G CA$H to start, and there's a daily drop to claim. You also get a share when friends you invite spend theirs. You can buy more, or join OG B0T PRO. O.G CA$H is only for use in OGSTREAMZ apps and can't be cashed out.

OG B0T PRO renews automatically until you cancel. Cancel any time in Google Play under Payments and subscriptions.

KEEP IT FUN
Songs and replies are made with AI. No hate, no threats and no slurs. Tracks and Battle Zone messages have a Report button.

Terms: https://ogbot.co.uk/terms
Privacy: https://ogbot.co.uk/policy
Delete your account: https://ogbot.co.uk/delete-account

## What was taken out, and why

| Old claim | Why it went |
|---|---|
| "OG Coins" | It's O.G CA$H now |
| "VIP Access passes and exclusive bonus sound packs" | It's PRO now, and there are no sound packs in the code |
| "flexible direct checkout" | The phone app only sells through Google Play |
| "completing daily challenges" | There's a daily drop to claim, not challenges |
| "zero invasive telemetry", "no device fingerprinting" | A random device token is used against free-account abuse, and `/policy` says so |
| "fully mastered", "in seconds", "high-performance", "ultimate" | Can't be proved |
| "Built-in background player with uninterrupted playback" | Not tested with the phone locked, so it isn't promised |
| The old word for the battles | House wording is cuss battle |

Trading, OG VAULT and website card checkout stay out of the listing: the app hides them (`src/lib/native-policy.ts`).

## Before it goes to Google

1. Sign the version 13 bundle with the OG BOT upload key (only the Boss opens it).
2. Upload it to **internal testing** first and check the icon and name on a real phone.
3. Make a new production release with version 13. **Don't send the waiting "OG PRODUCTION 2" release:** it has the old icon.
4. Paste in this name, text and pictures.
5. Answer the open "App-level trader status and Terms of Service" declaration.
6. Check that O.G CA$H and PRO can really be bought in this app (Play products linked in RevenueCat). If not, take the
   buying lines out until they can.
7. Check the app content answers still fit: strong language, user chat, AI content, microphone, in-app purchases, adults only.
