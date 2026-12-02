# OG B0T Roast Tracks: store listing and settings

Everything to type into Google Play Console and App Store Connect, tab by tab. Screenshots are in
`screenshots/` (1080×1920, Play- and App Store-safe). Same guide in OG VAULT → OG HUB → OG B0T →
OG BOT STUDIO → SUB APPS → ROAST TRACKS.

## The listing text

- **App name (30 max):** OG B0T Roast Tracks
- **Short description (Play, 80 max):** AI diss tracks with real vocals. Name them, pick a style, OG B0T sings it.
- **Subtitle (App Store, 30 max):** AI diss tracks, real vocals
- **Promotional text (App Store, 170 max):** Type a name, pick a sound and OG B0T cooks a full diss track with real vocals and cover art. PG savage or 18+, your call.
- **Keywords (App Store, 100 max):** diss track,ai song,ai music,rap,song maker,lyrics,birthday song,funny song,drill,music
- **Full description:**

> Diss them in a song.
>
> Type who it's for and what they did, pick a style, and OG B0T writes the bars and sings the whole
> track with real vocals. Birthday cuss, group-chat beef, the mate who never buys a round: cook a
> track they'll never live down.
>
> • Real vocals, full song: hip hop, drill, rap, trap, pop, R&B, Afrobeats, bhangra, lo-fi and 40+ more
> • PG or 18+: PG still goes for the jugular with savage insults, just no swearing. 18+ has no filter.
> • Over 50 languages, mix two in one track
> • Cover art and a share link for every track
> • Edit the lyrics, regenerate, download
> • Free welcome coins when you join
>
> Tracks are made with AI. Be savage, not hateful: no slurs, threats or hate, and nothing about
> anyone's race, religion, disability, gender or sexuality.
>
> By OG Streamz. Terms: https://ogbot.co.uk/terms · Privacy: https://ogbot.co.uk/policy

- **Category:** Music (Play: Music & Audio; App Store: Music)
- **Contact email:** ogbot196@gmail.com · **Website:** https://roasttracks.ogbot.co.uk (until the web
  address is live: https://ogbot.co.uk)
- **Privacy policy:** https://ogbot.co.uk/policy · **Delete account:** https://ogbot.co.uk/delete-account
- **Screenshots (in this order):** 1-home, 2-whos-it-for, 3-pick-the-sound, 4-pg-or-18. Add a
  signed-in Library and a finished track screen when you have them (take them on your phone).
- **Still needed:** a 512×512 icon and a 1024×500 feature graphic (Play).

## Google Play Console, tab by tab

**Create app:** name OG B0T Roast Tracks · default language English (UK) · App · Free · tick the
declarations.

**Dashboard → Set up your app** (Policy → App content):

| Tab | What to choose |
|---|---|
| Privacy policy | https://ogbot.co.uk/policy |
| App access | "All or some functionality is restricted" → add a test account (username + password) and the note "Sign in on the start screen; tap Create to make a track." |
| Ads | No, the app has no ads |
| Content rating (IARC) | Category: **Entertainment**. Users can share content: Yes (tracks have share links). Crude humour: Yes. Profanity: Yes (only when the user picks 18+). No violence, sexual content, drugs or gambling. Expect a Teen to Mature rating; that's fine for an 18+ audience. |
| Target audience | **18 and over only** (18+ tracks can be explicit). Don't tick "appeals to children". |
| News app | No |
| Data safety | Collected: email address (account), user IDs, app activity (tracks made), user-generated content (lyrics and audio you create), purchase history. All encrypted in transit. Users can request deletion (https://ogbot.co.uk/delete-account). Not shared with third parties for ads. Used for: app functionality, account management. |
| Government apps / Financial features / Health | No / None / None |
| Generative AI | Declare the app generates AI content (songs and lyrics). Needs the in-app **Report** button first (see README). |

**Store presence → Main store listing:** the text above, icon, feature graphic, screenshots.
**Store settings:** category Music & Audio, email ogbot196@gmail.com, website as above.

**Monetisation → Products:** create the in-app products (coin packs, PRO) with the same ids as
OG B0T's, then set them up in RevenueCat as a new app for `og.bot.roasttracks` and put its public
Android key in `src/sub-apps/registry.ts`.

**Release → Testing → Internal testing:** create a release, let Google manage the app signing key
(Play App Signing), upload the `.aab` from Android Studio (Build → Generate Signed App Bundle),
add yourself as a tester. When happy: Production → Create release → same `.aab` → roll out.

## App Store Connect, tab by tab

**My Apps → +** New App: iOS, name OG B0T Roast Tracks, language English (UK), bundle id
`uk.co.ogbot.roasttracks` (register it first under Certificates, Identifiers & Profiles), SKU
`roast-tracks`.

| Tab | What to enter |
|---|---|
| App Information | Subtitle above · Category Music (secondary Entertainment) · Content rights: no third-party content · Age rating: Profanity or Crude Humour **Frequent/Intense** (because of 18+ mode), everything else None → 17+ |
| Pricing and Availability | Free · all territories |
| App Privacy | Privacy policy URL above · Data: Contact info (email), Identifiers (user ID), User content (audio, lyrics), Purchases; all linked to the user, none used for tracking |
| Version (1.0) | Screenshots (6.7" and 5.5"), promotional text, description, keywords, support URL https://ogbot.co.uk/terms, marketing URL as website · Build: upload from Xcode (Product → Archive → Distribute) · Sign-in required: give the same test account · Notes: "AI makes the songs; PG mode never swears; 18+ is opt-in." |
| In-App Purchases | Same products as Google Play, then RevenueCat iOS key into `src/sub-apps/registry.ts` |

Apple guideline 1.2 (user-generated content) also wants the Report button and a way to block
abusive users; get the Report button added before submitting.
