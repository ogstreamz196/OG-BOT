# Pizza Hero 3.9.1 — independent published-asset Classic verification
27 Dec 2026, 04:28 UTC. Source CoDUB-Launchpad main 371f2c08df1f01e6214ea9366d7965b1786a3bed, PR #436. Both domains' exact assets were checked against Git in the 02:26 release check. This session fetched fresh public /games/pizza-hero assets from codubstudio.co.uk with no-cache; Git blob SHA-1 HTML 2b9c14068e5341a0481c7e71f9bd92f5bf904477, game 7272c34e88c7bfebd99cbae4b2d929d2c1f70ec7, fingers 2f65923d9def8cec7dd8cc86515075e4af905fa4, version 23e728eeb2549e5c294594556d1151843329ed7f.

Exact existing public HTML/JS, fonts and icons copied to a private test fixture in Chromium 152, real Three.js using SwiftShader, every request intercepted with local static file allowlist; service workers blocked, synthetic fresh storage, sound off plus browser muted. No accounts, live scores, customer data, purchase, network API, media fetch, CoDev edits or paid credits. Existing exposed debug clock steps real game physics, steer toward real spawned toppings, no injection of score/life/ingredient/level or changing game code. Verified actual touch buttons on phone and click on desktop; actual ArrowLeft moves pizza, pause/resume, exactly 7 of 8 remains play, eighth enables oven, untapped oven needle goes both directions and reflects, golden tap gives 3 stars, Serve goes to next round. Key controls tested in viewport and >=44 CSS px. All three passed zero page errors and zero missing/blocked asset requests. Round 2 required 12 portrait and 10 landscape/desktop, as allowed by existing random progression. Desktop first screenshot timed out at 30s; standalone retry with 120s captured all five images and passed. Paused mobile screenshots were captured before 200ms hint refresh; desktop after 700ms had no hint, not evidence of a persistent overlay bug.

| Viewport | Classic first/next topping target | Result |
|---|---|---|
| 390 × 844 | 8 → 12 | PASS |
| 844 × 390 | 8 → 10 | PASS |
| 1440 × 900 | 8 → 10 | PASS |

## Evidence files
- portrait-contact.webp, 1254×556, 115218 bytes, SHA256 fd3cc0fa3f50ec7f16d371efbbc315879031c1c8cd8ffd96fdd7beac712397cb. Five actual portrait screenshots: menu, pause, seven toppings, golden oven, perfect serve.
- landscape-contact.webp, 1322×476, 96342 bytes, SHA256 23a9d13797bfb9b9d5608bb519bde6b4c5e5b06bca535fff8424650162ca3ffe. Same sequence on landscape phone.
- desktop-contact.webp, 1784×806, 171720 bytes, SHA256 6312aa27e7b3538fb68f0168bc99829651fea46ffcead97a0beb55c582d9c682. Same sequence on desktop.
- run.py and desktop.py: exact local test driver (desktop retry), run with isolated fixture at /tmp/pizza-verify/games/pizza-hero and Chromium 152 at /tmp/chromium.

15 real screenshots reviewed via these compressed contact sheets; no visual obstruction of the exercised controls. These are supplemental Classic first-round proof, not a substitute for the full PR CI suite. CI already verified several Classic pizzas and Slice at the three sizes; Slice, higher difficulty, account/catalogue integration and long play were not independently replayed in this session. Original GitHub screenshot artifact upload still failed quota, no recovery claimed. No release or website source changed.
