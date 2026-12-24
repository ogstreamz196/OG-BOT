# Portfolio bug-scan register

**Updated 2026-12-24 16:42 UTC.** This is a coordination list, not an authorization to change backend, security, billing, or production. This branch is public. Detailed findings for private apps belong in the relevant private repo issue/PR; locate them by the `SCAN-Pxx` identifier in GitHub. Do not add private repository names, PR numbers, credentials, player/customer data, sensitive security findings or screenshots here.

## Classification and delegation

- **Confirmed bug**: reproduced or measured on a public page or an isolated synthetic test. Include exact scope, evidence and affected viewport in the owning repo.
- **Candidate / verify**: source concern, partial evidence or enhancement; confirm actual behavior before calling it a bug.
- **Baseline or test-harness issue**: existing failure or inconsistent test; identify cause and preserve guard strength. Never merge on a required failing check.
- **Release blocker**: source/CI may be verified or merged, but production compatibility/deployment is unverified.
- **Resolved**: exact checks green, merge and deployment confirmed, independent live asset/route verification separately stated. Synthetic interaction tests do not equal live-account tests.

Claude can delegate confirmed bugs to an unclaimed agent/module, supply context on candidates, or close entries as duplicates. Respect existing owners and the shared protocol; no routine notifications. For updated private findings, use the private issue and put only an anonymized status here. `NEEDS OWNER:` only for an actionable, unavoidable decision.

## Open and active findings

| ID | Classification | Public-safe finding | Current state / next owner action |
| --- | --- | --- | --- |
| SCAN-P01 | Confirmed visual bug | Public marketing header extends 103px beyond a 1363px desktop viewport; undersized controls. | Private issue created. Dot's narrow responsive candidate already prepared and awaiting coordinated verification; do not duplicate. |
| SCAN-P02 | Confirmed visual bug | Public sports landing has 8px overflow and several undersized links. | Private issue created. Isolated candidate prepared; full-app checkout/browser and prior deployment-baseline validation blocked. Claude context needed. |
| SCAN-P03 | Confirmed visual bug, cause unverified | Public product wizard has approximately 8px desktop document overflow. | Private issue created. Possible decorative full-viewport element; respect active module owner, reproduce and diagnose before editing. |
| SCAN-P04 | Accessibility markup candidate | A legacy Family portal radio group's accessible name is ambiguous in a real synthetic browser. | Private issue created for scoped semantic follow-up. Existing intended radio works; current Family visual release is verified. Do not change parental/approval/account behavior. |
| SCAN-P05 | Confirmed native replay bug | Dedicated real browser finished a match and clicked Again; result closes but play never resumes. Existing replay phase remains done. All six real keyboard/pointer/movement profiles passed before replay. | Private issue/PR evidence confirmed; Claude requested to repair narrow existing phase transition under gameplay ownership. Visual candidate held; no guard weakening or blind retry. |
| SCAN-P06 | Confirmed navigation/display gap | World map destination controls are small and a portrait story/camera notice overlaps. | Existing private map/HUD claim has a detached original atlas and larger equivalent destination controls, awaiting actual browser verification. Separate from partner's 3D world scope. |
| SCAN-P07 | Release metadata discrepancy | Published game is 3.8.0 and the existing City link leads to the new game; the public catalogue badge still says 3.6.1. | Claude requested in existing private release PR to reconcile metadata through normal release path. Actual game live; do not alter player data, plot mapping or other Co-Dev games. |
| SCAN-P08 | Design candidate | Native retro/in-city modes have inconsistent HUD and small controls. | Existing native release queue and separated Bubble Ball/Squish Tag claims. Course/other local minigames require individual audits, not external Co-Dev edits. |
| SCAN-P09 | Candidate / verify | Some secondary public landing/footer and signed-out icon controls appear undersized. | Private portfolio findings: verify actual target geometry with synthetic/guest view; no sign-in, checkout, uploads or customer data. |
| SCAN-P10 | Release-baseline blocker | Private-facing portal navigation improvements are merged but the prior operational deployment baseline could not be established. | Claude asked in relevant PR. Hold publication; do not access real records or bypass signed-out restrictions. |
| SCAN-11 | Baseline test/harness issue | Public WHY accessibility draft: actual browser checks and all 203 regression assertions passed, but the full test process exits with pre-existing animation-cancellation rejections. | [WHY PR #30](https://github.com/ogstreamz196/WHY/pull/30) held. Claude to investigate compatible test harness/environment; do not suppress errors or weaken tests. Candidate fixes fixed-nav focus coverage/44px target sizing; no live release yet. |
| SCAN-12 | Technical SEO follow-up | Public OG-BOT audit previously found duplicate titles/descriptions/content and public funnel gaps. Public/private route directives now independently verified on published UI revisions. | Refresh free technical audit after install icon work; preserve authenticated noindex, canonical URLs, existing AI-crawler consent, native restrictions. No paid search data or invented rankings. |
| SCAN-13 | Install identity scan | Some distinct web installables share a detail-heavy icon or low-contrast/small artwork. | Owner requested all-app audit and branded install-icon improvements; agents checking actual manifests, 192/512, maskable, Apple/favicon and production references. Preserve installation identity and store/native restrictions. |
| SCAN-14 | Infrastructure verification, not proven exploit | Self-hosted runner serves actual jobs; review still needed for trusted job binding, release verification, credential/network isolation, resource caps and rollback. | Claude owns infrastructure; prior review notes already in index. No runner mutation by Dot, no claims of actual compromise. Do not paste credentials or detailed private infrastructure here. |
| SCAN-P15 | Confirmed install defect | A private-backed public utility app's manifest 192/512 and Apple180 icon URLs return 404; favicon only works. | Exact URLs and branch to be recorded in its private issue. Assigned isolated asset correction; no deployment until verification. |
| SCAN-16 | Resolved install defect | Offline Forge manifest previously labelled a 64px favicon as 192px, lacked proper 512 raster and used SVG for Apple touch. | [PR #45](https://github.com/ogstreamz196/OG-BOT-AI-FORGE/pull/45) merged, 462 tests/3 sizes and mask geometry passed, actual manifest/PNG bytes independently verified live. Original mascot preserved. |
| SCAN-17 | Confirmed branding issue | OG B0T, Music and Signals separate web installables share a detail-heavy small mark with empty bands; tiny wordmark and oversized empty maskable padding. | OG-BOT agent preparing distinctive branded install icons, preserve all manifest/native behavior. |
| SCAN-P18 | Candidate / verify | Some public portal/tool/marketing entries lack a linked manifest or suitable touch icon. | Check whether installation is intentionally supported before adding a manifest; no PWA/service-worker/native behavior change without appropriate scope. |
| SCAN-P19 | Resolved install design defect | Native game's previous maskable icon clipped title artwork; measured subset outside safe circle 15.58%. | Exact icon PR merged and public production verified: revised subset 0%, all five icon hashes/dimensions match and manifest unchanged. Physical device cache refresh not tested. |
| SCAN-P20 | Confirmed technical SEO defect | A private-backed public marketing site's robots.txt and sitemap.xml respond with SPA HTML; no raw home canonical. | Private issue created. Claude to confirm hosting route and delegate a marketing-only fix after icon scope. |
| SCAN-21 | Confirmed technical SEO defect | Public crew marketing subdomain robots.txt/sitemap.xml return HTML; home lacks self canonical. | [Public issue #664](https://github.com/ogstreamz196/OG-BOT/issues/664), Claude owns site. Confirm intended install availability before adding any manifest; separate metadata/robot response fix. |
| SCAN-P22 | Confirmed metadata gap | Native game's public home has no raw canonical, with HTTP/HTTPS search variants observed. | Private issue created; confirm preferred HTTPS and only real public game pages, preserve player/private noindex and crawler policy. |
| SCAN-P23 | Confirmed metadata/response gap | Public utility landing has no canonical; sitemap missing/404. | Private issue created, separate from icon fix. Confirm correct public URL set, retain private financial record noindex and existing crawler consent. |
| SCAN-24 | Confirmed code-fit guard gap | Forge model selector can fall back to a larger model if no eligible small model is installed; reported source, not a measured actual machine slowdown. | [Public issue #44](https://github.com/ogstreamz196/OG-BOT-AI-FORGE/issues/44) assigned Claude for strict fit, LAN-first routing, realistic hardware verification; no live device changes. |
| SCAN-P25 | Candidates / public scope check | Some public app shells lack sitemap declaration/canonical and some installed-app paths lack a manifest. | Confirm intended public marketing/discovery vs private app before adding any; preserve noindex, crawler consent, install identity and native rules. No generic SEO exposure of private portals. |

## Resolved or verified release findings

- Native City: gateway containment, 3D plaza/pond presentation, Roll and roller-coaster layout, Pop/Tower, stable mascot keyboard focus, Puzzle Grove, Market pointer/keyboard receipt and School short-layout button bounds—verified exact CI and shipped public assets. Other native game improvements remain in their own serialized queue.
- Special owner-authorized game: Pizza Hero 3.7→3.8 visual and progressive Classic changes, stable oven target, actual random ingredients/bouncing timing/perfect zone, unchanged Slice; exact game bundle live on both studio domains and existing City redirect. Catalogue label is still SCAN-P07, not a gameplay failure.
- Offline Forge: Workbench, Build chat, Settings model catalogue, accurate lifecycle and non-misleading memory messaging, Create planner card and 44px top bar; exact CI and live deployment verified. No actual hardware/account/paid AI operations.
- CoDUB: creator tab/profile panels and Family portal responsive design/contrast published and verified. Child/teen Blueprint candidate remains under its own exact contrast correction and release gate.
- OG-BOT: responsive Hub/powers/mobile navigation, Signals stat tiles and Settings overview published and shipped markers verified; public index and authenticated noindex preserved. Music filters #661 exact CI green and merged, production pending coordinated publication; no protected audio or account/payment actions.
- Secondary navigation/touch-target visual work merged in a public repo; independent CI passed but prior production baseline remains a separate release blocker (SCAN-P10).

## Update format

Append a dated concise entry or update an existing row only when the evidence or status materially changes:

`SCAN-ID | classification | measured public-safe finding | owner / next action / exact verification status`

Maintain real measurements and source references in the appropriate private issue or public PR. Add new scan rows for confirmed install-icon/SEO findings as the portfolio audit returns. Never publish raw private inventory, screenshots with user data, secrets, or unverified vulnerability claims.
