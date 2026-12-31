# OG BOT (`og.bot`): Google Play listing

**Draft, updated 2026-12-27 for the under-18 phone app (#692). Nothing here has been typed into Play Console or sent to Google.**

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
- **Short description:** Make AI songs about anyone, and trade playful insults with OG B0T.
- **Category:** App, Music & Audio
- **Contact:** ogbot196@gmail.com, https://ogbot.co.uk
- **Graphics:** `icon-512.png` (already the draft's icon), `feature-graphic-1024x500.png`, `screenshots/` 1 to 4 in order.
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

CUSS OG B0T
Trade quick, silly insults with OG B0T in your own private chat, by typing or by voice message. It cusses back without swearing. You can ask it for advice, song ideas or a laugh too.

HEAR WHAT PEOPLE MADE
Play tracks from the community, with shuffle and repeat. When you make a song, choose whether to share it or keep it private.

KEPT CLEAN
Songs you make in this app are PG, and OG B0T doesn't swear here. You need to be 13 or over.

O.G CA$H AND PRO
New members get some free O.G CA$H to start, and there's a daily drop to claim. You also get a share when friends you invite spend theirs. You can buy more, or join OG B0T PRO. O.G CA$H is only for use in OGSTREAMZ apps and can't be cashed out.

OG B0T PRO renews automatically until you cancel. Cancel any time in Google Play under Payments and subscriptions.

KEEP IT FUN
Songs and replies are made with AI. No hate, no threats and no slurs. Your songs and shared tracks have a Report button.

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
| The Battle Zone room and 18+ songs | Since 2026-12-27 the phone app is always the under-18 version: private chat, no swearing, PG songs (`src/lib/age-mode.ts`) |
| The old word for the battles | House wording is cuss |

Trading, OG VAULT and website card checkout stay out of the listing: the app hides them (`src/lib/native-policy.ts`).

## Before it goes to Google

1. Done: version 13 (1.1.1) is signed and on **internal testing** (seen in Play Console 2026-12-31).
2. Install it from internal testing and check the icon and name on a real phone.
3. Make a new production release with version 13. **Don't send the waiting "OG PRODUCTION 2" release:** it has the old icon.
4. Paste in this name, text and pictures.
5. Answer the open "App-level trader status and Terms of Service" declaration.
6. O.G CA$H packs, the track unlock and both memberships are active in Play Console (checked 2026-12-27) and match the
   code. Still to do: buy one with a test account on internal testing. The two memberships are still named "OG VIP PASS".
7. Redo the app content answers for the under-18 version: target age 13 and over, no strong language, AI content, private
   chat, microphone, in-app purchases.
8. The app's welcome page still says "Battle Zone, live now" and "Bank O.G CA$H for every hit", but the button opens a
   private chat. Fix those words in the phone app first, or Google could call it misleading again.
