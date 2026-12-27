# Squishy City — Dash and Glide independent visual QA
27 Dec 2026, 05:00 UTC. Current public published revision f4a1258ebce315d08e576c4ee2d4cd585e6ac75d (#75 includes prior artwork improvements). Fresh no-cache static assets from squishy.city, exact SHA256:
- index-Dk_Rq-li.js a7422cecf1bc98b529576a08490ab3ebdde76f8596358d51f65e99c146afffeb
- dash-if1shGee.js 1e389603d3c974c26fd8f01d72e542c5ce2e99428a519b0e236a96b5e975fabb
- glide-D9hyIQcp.js 75cbe691348da76b902d2c947789ff976c4ec4f0ec0433b3dd644765fe4c7a03
- ArcadeFrame-CFBYm2vT.js 80dd303cb92b2e15b1e97967c2b760f33acfe6a6937c587222094af1f9cd9db2

Local isolated Chromium 152; static assets prefetched from public published paths; route fulfill allowlist, no live API, service worker blocked, synthetic fresh local save (8–10 age band), social off, game sound/voice off and Chromium muted. Host-injected analytics script removed from local fixture only (see private SCAN-46, no live change); real leaderboard read intercepted and returns synthetic empty list; no score submission or actual player/customer data. Canvas instrumentation only reads actual draw arguments, real elapsed game time and real controls, no state, reward, clock or score fabrication.

Six journeys pass: for both games 390×844 portrait showed existing explicit landscape orientation gate; then simulated physical rotation to 844×390 and played. Also tested direct 844×390 and 1440×900. Actual Dash jump catches coins, Combo ×3/×4 white on pink badge independently observed and captured on each profile; actual Duck, Home and Keep playing. Glide actual touch hold and release on phone, mouse hold/release desktop; actual Rising / Hold to rise text, moved sun clear of HUD. All Home dialogs freeze actual canvas pixel data for 650ms and Keep playing resumes. Exercised Home/Play/Jump/Duck/Keep playing reachable and key touch controls >=44px after animations settle; no console page exceptions, no missing static requests; no real leaderboard request. Desktop Dash initially observed transient animated dialog <44px before settling, corrected only test wait; settled controls pass. This is scoped level-one visual/interaction check, no full playthrough, other worlds, other age bands, leaderboard or real device check. CI 565/92 tests and browser smoke had passed; private CI artifact quota remains blocked.

## Evidence
- dash-contact.webp — 1520×763, 127762 bytes, SHA256 239084f0a2c3760fdd651ef48a152964414ae25da8d0c3cca3bf877f919d10eb. Actual 12 screenshots: each profile intro, combo, gameplay, Home pause.
- glide-contact.webp — 1520×763, 98012 bytes, SHA256 f2aab4d1f44adf9d365a5ec2bb24695975c0e6bf34e5092893de726b55123687. Actual 12 screenshots: each profile intro, rising, gliding, Home pause.
- orientation-contact.webp — 570×604, 12692 bytes, SHA256 4d1e30b2a0868389e66e1eb8041bb285bb12a56698e2e05ab743f2c26ef1e86e. Actual portrait orientation gate for both games.
- arcade.py and results.json — exact local driver and six results, assuming public static fixture fetched into /tmp/cityqa and Chromium 152 at /tmp/chromium. fetch.py and manifest.json — static asset prefetched allowlist and SHA256 digest evidence. Raw HTML, analytics context tokens and telemetry script intentionally not archived.

26 screenshots reviewed; source and production unchanged. No paid credits, real child data or other agents' files modified.
