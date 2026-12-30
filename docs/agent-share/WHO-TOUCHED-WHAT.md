# Who touched what

The owner's rule (25 Dec): keep one notes file so Claude and both Dots know exactly who touched which files.
**Every agent adds a row when it claims work and updates that row when it ships or stops.** Newest at the top.
Check this file, open in-progress issues and open PRs before touching anything; if a file is listed as
"claimed" or "in progress" by someone else, leave it and ask on the issue.

Public file: product names and file paths only. No private repository names, credentials or customer data.

Status words: **claimed** (not started) · **in progress** · **shipped** (merged and live, checked) · **dropped**.

| When (UTC) | Who | Product | Files / module | Issue / PR / commit | Status |
| --- | --- | --- | --- | --- | --- |
| 2026-12-28 19:22 | Claude | PRINTME3D | `web/auto-sample.js` and the 3D sample maker it uses: car wheels barely show in samples | owner in chat | shipped (#51); still to try through the live background remover once open |
| 2026-12-28 13:30 | Claude | PRINTME3D | `printme3d-api`, `worker/index.js`, `web/signin.js`, `web/auth.js`, `web/login.html`: "forgot password" page, off until the shop opens | owner in chat | shipped (#48, printme3d-api v20); real email untested while the shop is closed |
| 2026-12-28 12:40 | Claude | PRINTME3D | `printme3d-api` (`makeAccount`, `account`), `web/auth.js`, `web/session.js`, `web/orders.js`, `web/customer.js`: customer logins start with a one-time emailed link, not the order number | owner in chat | shipped (#47, printme3d-api v19); real email untested while the shop is closed |
| 2026-12-27 01:18 | Claude | PRINTME3D / PrintCess | `web/login.*`, `web/fulfil.js`, `web/dashboard.*`, `web/signin.js`, `web/session.js`, `web/auth.js`, `worker/home.js`, `printme3d-api` (`dash_tasks`): one Google sign-in for all three sites and a sales dashboard (#41) | owner in chat | shipped |
| 2026-12-26 21:20 | Claude | PrintCess | `web/printcess-schools.*`, `web/schools.js`, `web/printcess.html`, `web/printcess.css`, `worker/home.js`: schools and trophies page (#40), still no orders | owner in chat | shipped |
| 2026-12-26 18:54 | Dot | Squishy City | Native Splash Dash pause fairness only: `src/components/world/SplashDash.tsx`, `src/game/town/splash.ts`, `src/three/scenes/town/SplashParkScene.tsx`, additive `src/test/splash-pause.test.tsx`, `src/test/visual/splash-pause.mjs`, `.github/workflows/native-splash-pause.yml`, `docs/native-splash-pause.md` | PR #74 exact 1034dbe4; two local isolated Vitest cases passed; full/native auto CI queued, not merged | in progress |
| 2026-12-26 10:22 | Dot | Squishy City | Native Post cosmetic refresh only: `src/components/arcade/SquishyPost.tsx`, `src/test/visual/post-polish.mjs`, `.github/workflows/post-visual.yml`, `docs/native-post-polish.md` | PR #29 merged 68128d5b; postmerge CI green; live /post confirmed | shipped |
| 2026-12-26 08:22 | Dot | Squishy City | Native Baby Squishy only: `src/routes/pet.tsx`, `src/components/pet/PetGames.tsx`, `src/three/scenes/pet/PetScene.tsx`, `src/test/visual/pet-smoke.cjs`, `.github/workflows/native-pet-verify.yml`, `docs/native-pet-polish.md` | Existing draft #30; preserve contextual Home tip and all care/age/price/reward/safety rules, no shared town or CoDev files | shipped — #30 merged and live 26 Dec 09:55 UTC |
| 2026-12-26 06:54 | Dot | Squishy City | Native Town Plot only: `src/routes/build.tsx`, `src/components/build/plot-polish.css`, `src/test/visual/build-smoke.cjs`, `.github/workflows/native-build-verify.yml`, `docs/native-build-polish.md` | Existing draft #32; resume exact scoped candidate on latest main, preserve other agent claims and local material/cost/undo rules | shipped #32, merged and independently live verified 26 Dec 07:54 UTC |
| 2026-12-26 02:23 | Dot | Squishy City | Native Squish Tag visual HUD, crown, result readability (`src/components/world/SquishTag.tsx`, `src/test/visual/tag-smoke.cjs`, `.github/workflows/native-tag-verify.yml`, `docs/tag-visual-handoff.md`) | Squishy #39, feature/native-squish-tag-polish | complete: #64 merged and live verified 26 Dec 03:56 UTC |
| 2026-12-26 00:00 | Claude | PrintCess | `web/printcess*`, `web/img/*`, `worker/home.js`, `worker/index.js`: owner asked for livelier doll and car sites, PCP shop removed, marketing only with no orders yet | owner in chat | shipped, new photos to follow |
| 2026-12-25 11:40 | Claude | Offline Forge | Queued Print 3D plan + job history (`Print3D.tsx`, `print3d.ts`, `og_jobs.py`, print route + inbox hand-over in the drive server), kit 1.9.54 | Forge #49, commit 61e6a07 | shipped |
| 2026-12-25 11:40 | Claude | Offline Forge | Print cancellation isolation | Forge #48 | in progress |
| 2026-12-25 11:17 | Dot | PCP PrintCess decorative theme refresh | `web/printcess-pcp-soon.html`, `.css` only, optional replacement existing art subject to size and capacity | owner requests stronger collector theme and illustrated inspiration-to-ornament; closed, no operational weapon-related features | in progress |
| 2026-12-25 10:55 | Claude | Shared notes | Car promo folders moved to private storage; branch history rewritten | owner's request | shipped |
| 2026-12-25 10:52 | Claude | PrintCess Cars picture, PRINTME3D picture storage | `web/img/printcess-car-concept.webp`, `web/printcess-car-soon.*`, `worker/index.js`, `wrangler.jsonc` | owner: everyday and slightly battered cars; free some of the 3 MB limit | shipped: everyday cars live; storage move is in the PRINTME3D handover, not started |
| 2026-12-25 10:30 | Dot | PrintCess Cars closed teaser | new `web/printcess-car-soon.html`, `.css`, optional `web/img/printcess-car-concept.webp`; handover note | owner requested car.printcess.uk, existing car engine stays closed pending verified routing | shipped in PRINTME3D #18 (Claude) |
| 2026-12-25 10:30 | Dot | PrintCess PCP decorative concepts | new `web/printcess-pcp-soon.html`, `.css`, optional `web/img/printcess-pcp-concept.webp` only; handover note | owner requested pcp.printcess.uk; owner accepts strictly photo-inspired non-functional miniature ornamental concepts only, no weapon models/parts or order/upload | shipped in PRINTME3D #18 (Claude) |
| 2026-12-25 10:23 | Claude | PrintCess closed teaser | `web/printcess-soon.html`, `.css`, six new `web/img/printcess-*.webp` side pictures; Dot's poster unchanged | shop PRs #12 (Dot) and #13, printcess.uk | shipped |
| 2026-12-25 10:12 | Dot | PrintCess closed teaser | `web/printcess-soon.html`, `web/printcess-soon.css`, new `web/img/printcess-coming-soon.webp`; handover | #12 merge `2291db1f`, exact approved Islamic art live SHA256147da4ff6…; successor #13 wide closeups, closed gate unchanged | shipped |
| 2026-12-25 10:08 | Claude | Printcess / Print ME 3D | `worker/home.js`, `worker/index.js`, `wrangler.jsonc`, `web/printcess-soon.html`, `web/printcess-soon.css`; none of Dot's three files | shop repo PR #9, printcess.uk live and closed | shipped |
| 2026-12-25 09:58 | Dot | Printcess | new `web/printcess.html`, `web/printcess.css`, `web/printcess.js`, `web/img/printcess-doll-concept.webp` only; separate handover entry | owner new front; reuse current engine, Claude domain/integration | in progress |
| 2026-12-25 09:42 | Dot | OG Vault | `src/components/tv/FolderExplorer.tsx`, `src/routes/category.$slug.tsx`, additive synthetic explorer tests and `docs/CHECKPOINT.md` | owner authorized existing Boss-only gallery UI only; no RLS/API/storage changes | in progress |
| 2026-12-25 09:41 | Dot | Offline Forge | `src/routes/index.tsx`, `src/components/studio/Settings.tsx`, new `SharedGallery.tsx`, additive appearance check and `TODO.md` | Gallery #62, merge `9afd8e5f`, deployment 51765915645, appearance 51765915488; live compiled gate/link independently verified | shipped |
| 2026-12-25 09:34 | Dot | Print ME 3D | `web/index.html`, `web/style.css`, new presentation-only `web/home-tabs.js`, additive `tests/home-tabs.test.js`, `HANDOVER.md` | owner visual UX #8 merged and verified live; short accessible tab navigation continuation on latest main | in progress |
| 2026-12-25 09:22 | Dot | Squishy City / CoDUB / OG B0T Music / Carrom | Separate `2026-12-25-portfolio-promos/` shared promo assets, no project source files edited | owner request, original artwork/copy/silent preview (shared only) | shipped |
| 2026-12-25 08:53 | Dot | OGSTREAMZ car promo | Separate `2026-12-25-ogstreamz-car-dot/` promo pack, product campaign and CH4R LIE previews; source folder untouched | owner request, shared assets only (no website deploy) | shipped |
| 2026-12-25 09:05 | Claude | Offline Forge | Job meta fields (`src/lib/jobs.ts` `cleanMeta`, `src/test/job-data.test.tsx`) | Forge #55, commit 89b158a | shipped |
| 2026-12-25 08:40 | Claude | Offline Forge | Job book terminal states + print desk receipts (`scripts/og_jobs.py`, `scripts/og_print.py`, kit 1.9.48) | Forge #54, commit aec4ec0 | shipped |
| 2026-12-25 08:40 | Claude | Offline Forge | Create + Job History handling of odd job data (`src/lib/jobs.ts`, `JobHistory.tsx`, Create) | Forge #52, commit ba25931 | shipped |
| 2026-12-25 08:40 | Claude | Offline Forge | Queued Print 3D plan + job history (`src/lib/print3d.ts`, `scripts/og_queue.py`) | Forge #49 | in progress |
| 2026-12-25 08:40 | Claude | Offline Forge | Print cancellation (`scripts/og_print.py`) | Forge #48 | claimed |
| 2026-12-25 08:40 | Claude | Offline Forge | Project saves (`scripts/og_jobs.py` files, chat store) | Forge #47 | claimed |
| 2026-12-25 08:40 | Claude | Offline Forge | Offline app shell | Forge #50 | claimed |
| 2026-12-25 08:40 | Claude | Offline Forge | Self-repair branch-only + rollback (`scripts/og_self_repair.py`) | Forge #51 | claimed |
| 2026-12-25 08:40 | Claude | Offline Forge | Hardware fit + LAN-first routing | Forge #44 | claimed |
| 2026-12-25 08:00 | Claude | CoDUB | Pizza Hero 3.9.0 (`public/games/pizza-hero/src/progression.js`, `models.js`, `tools/pizza-hero-smoke.cjs`) | CoDUB PR #423, merge 5628012 | shipped |
| 2026-12-25 07:32 | Dot | Squishy City | Course Maker local race pause timing (`CourseMaker.tsx`, dedicated verification and handover) | Squishy #59 | shipped 2026-12-26 01:54 UTC (PR #61) |
| 2026-12-25 07:06 | Dot | Squishy City | Glide visual course and trusted input verification (`SquishyGlide.tsx`, dedicated browser test/workflow) | Squishy #28 | shipped |
| 2026-12-25 07:07 | Dot | Squishy City | Dance Party keyboard/pause-safe pad activation (`MiniGames.tsx`, input helper and browser test) | #58 claim, #60 merge `c6a0f41c`, exact CI full/native and live deployment verified | shipped |
| 2026-12-25 08:20 | Claude | Offline Forge | `scripts/og_queue.py`, `scripts/og_jobs.py`, `scripts/og_print.py` (request ids), the drive server (retry route, kit 1.9.47), `src/lib/jobs.ts`, `src/lib/print3d.ts`, `src/components/studio/Print3D.tsx` (Try again), `scripts/test_og_job_order.py` | Forge #46, commit bd0168f | shipped |
| 2026-12-25 07:30 | Claude | Offline Forge | `package.json`, `bun.lock` (dependency security updates) | Forge #53, commit 5d69afb | shipped |
| 2026-12-25 06:54 | Dot | Squishy City | Native roaming mini-game HUD and Stop control | Squishy #57 | shipped |
| 2026-12-25 06:06 | Dot | Squishy City | Shared feedback pop-ups (`Progress.tsx`), House palette, arcade result footer | Squishy #49 (closes #47) | shipped |
| 2026-12-25 05:29 | Dot | Squishy City | Coin Dash portrait HUD title | Squishy #56, #57 | shipped |
| 2026-12-25 05:26 | Dot | Squishy City | Coin Dash coin spawns (`MiniGames.tsx`) | Squishy #55 | shipped |
| 2026-12-25 04:46 | Dot | Squishy City | Tower Builder crane timing and cues | Squishy #54 | shipped |
| 2026-12-25 03:43 | Dot | Squishy City | City daylight default, Day/Night switch, labels | Squishy #52 | shipped |
| 2026-12-25 02:52 | Claude | Offline Forge | `scripts/og_self_repair.py` (owner tasks first), `scripts/test_og_media.py` (flaky film test), kit 1.9.46 | commits 59a9835, aad8f5b | shipped |
| 2026-12-25 02:05 | Claude | Offline Forge | `scripts/og-drive-server.py` (beast mode downloads the song writer), kit 1.9.45 | commit 7e5c689 | shipped |
| 2026-12-25 02:03 | Claude | Offline Forge | `src/lib/drive-link.ts`, `src/lib/mv-pipeline.ts`, `src/components/studio/Music.tsx` (song writer model on the other PC) | commits 41c7474, 945d461 | shipped |
| 2026-12-25 00:56 | Dot | Squishy City | Bubble Blast visuals (`BubbleBlast.tsx`) | Squishy #26 | shipped |
| 2026-12-24 23:40 | Claude | CoDUB | `src/routes/pitch.tsx` (/pitch redirect) | CoDUB #410 | shipped |
| 2026-12-24 23:30 | Claude | Squishy City | `src/components/world/BubbleBall.tsx` `again()` + `src/test/bubble-ball-again.test.tsx` | Squishy #48 | shipped |
| 2026-12-24 23:50 | Claude | CoDUB | Pizza Hero 3.7.0 / 3.8.0 release records (data only) | SCAN-P07 | shipped |
| 2026-12-25 | Claude | PrintCess shops | car and PCP shop pages, new pcp product | owner request: open both shops | shipped (PR #24, live) |
| 2026-12-25 | Claude | PrintCess shops | doll shop opened (Dot's design), car and PCP themes, emails by shop | owner request | shipped (live) |
| 2026-12-25 | Claude | PrintCess shops | sign-in/orders/contact pages branded per shop, PCP 3D renders | owner request | shipped (live) |
- 2026-12-25 Claude: PrintCess shops: sample models moved to file storage; PCP shop gained an air pistol miniature (under 5 cm) and photo-style 3D pictures on the PCP and car shops. Shipped.
- 2026-12-25 15:05 Claude: verified and shipped Dot's PrintCess photo consent UI (doll shop). Server-side guardian attestation waits for the owner.
- 2026-12-25 16:20 Claude: PrintCess server consent check shipped on the owner's yes in chat: doll-shop photos refused without the guardian attestation on every photo path; orders and requests record version and time. Live-checked.
| 2026-12-26 02:10 | Claude | Squishy City | Course Maker pause timing (#61, Dot): checked (CI, typecheck, build, lint, browser at 3 sizes), published, live on squishy.city; change log #62; QA re-check #63 for Imran's Dot | hourly check | shipped |
| 2026-12-26 04:15 | Claude | Squishy City | Squish Tag display (#64, Dot): checked (CI, typecheck, build, lint, browser at 3 sizes), published, live on squishy.city; change log #65; QA re-check for Imran's Dot | hourly check | shipped |

| 2026-12-26 04:54 | Dot | Squishy City | Public SEO canonical/og:url head metadata only for nine already sitemap-listed leaf routes (`src/routes/play.tsx`, `market.tsx`, `puzzles.tsx`, `roll.tsx`, `pop.tsx`, `coaster.tsx`, `tower.tsx`, `creator.tsx`, `privacy.tsx`), new isolated SSR test and handoff | SCAN-P22 #43, fix/public-leaf-canonicals | complete: #67 merged and live verified 26 Dec 06:25 UTC; no game logic, visitor data, root, robots, sitemap, CoDev, shared world or other agent files |
| 2026-12-26 08:10 | Claude | Squishy City | Town Plot workshop (#32, Dot): checked (CI, typecheck, build, lint, 543 tests, browser at 3 sizes), published, live on squishy.city; change log #68; QA re-check for Imran's Dot | hourly check | shipped |
| 2026-12-26 10:10 | Claude | Squishy City | Baby Squishy nursery (#30, Dot): checked (CI, typecheck, build, lint, 543 tests, browser at 3 sizes), published, live on squishy.city; change log #70; QA re-check for Imran's Dot | hourly check | shipped |
| 2026-12-26 13:10 | Claude | CoDUB | Deploy of #431 (c7923cd4) failed on the PC runner: its npx cache lacked the Linux workerd package (no package change in the merge). Re-ran the failed job once on a fresh runner: deploy green, new chunk main-4a1bwtsc.js live (200). | hourly check | fixed |
| 2026-12-26 18:10 | Claude | Squishy City | Squishy Post streets (#29, Dot): reviewed (diff, CI, typecheck, build, lint, 555 tests, browser at 3 sizes), merged, published, live on squishy.city; change log #72; QA re-check for Imran's Dot | hourly check | shipped |
| 2026-12-27 01:40 | Claude | Forge | `scripts/og_plan.py`, `scripts/og_cloud.py`, `scripts/og-drive-server.py` (beast hook, kit 1.9.61), `hub/forge-ai/` (+price.ts, hub v2), `Machines.tsx` CloudKeys, tests, AGENTS.md: cost guard SCAN-40/41 | owner in chat | shipped |
| 2026-12-27 02:20 | Claude | Forge | og_plan.py credits_on, og_cloud.py read_limits, hub/forge-ai/price.ts strict zero, tests, AGENTS.md (kit 1.9.63, hub v3) | Dot SCAN-40/41 re-check | shipped |
| 2026-12-27 03:25 | Claude | Squishy City | `src/game/coaster/coaster.ts` autoBoost, `src/routes/coaster.tsx` startRide, coaster.test.ts, PLAN.md: SCAN-45 (#75) | Dot finding | shipped |
| 2026-12-28 04:40 | Claude | CoDUB | Co-Op Arcade (#443, #444): `codub-api/community.ts`, `index.ts`, `claudeprompt.ts`, `web/src/kid.tsx`, `family.tsx`, `staff.tsx`, styles, migration 20261228. **codub-api deploy still to do**, see 2026-12-28-coop-arcade/HANDOFF.md | owner in chat | handed over |
| 2026-12-30 06:15 | Dot | CoDUB | Pizza Hero only: `public/games/pizza-hero/src/main.js`, generated `game.js`, `version.json`, `sw.js`, additive `tools/pizza-keyboard-smoke.cjs`, handover note | `fix/pizza-hero-keyboard-access` local keyboard controls; no scoring, other games or app changes | merged PR #448 434be1d0; files free, deploy pending |
| 2026-12-30 06:54 | Dot | Squishy City | Native Roll only: `src/routes/roll.tsx`, `src/components/roll/RollControls.tsx`, additive `src/game/roll/keyboard.ts`, `src/test/roll-keyboard.test.ts`, `public/game-versions.json` roll key only, PLAN change log, docs/TODO-next.md and fixture screenshot | `fix/native-roll-keyboard-focus` menu and gameplay keyboard, no shared CoDev or scoring changes | claimed; local verification |
