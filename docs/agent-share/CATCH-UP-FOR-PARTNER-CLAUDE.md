# Catch-up for the partner's Claude (25 Dec, 08:45 UTC)

The owner asked: "Partner claude has started work. Get him up to date." This is everything you need to join without stepping on anyone.

## 1. Who is working right now
| Agent | Doing | Where to look |
| --- | --- | --- |
| **Claude (owner's session)** | Offline Forge audit fixes #44, #47–#52, #54 (in that order), and Pizza Hero 3.9.0 | [WHO-TOUCHED-WHAT.md](WHO-TOUCHED-WHAT.md) |
| **Dot** | Squishy City native game polish (one game per PR, publishes its own), Forge audits | open `dot-task` issues and `dot/*` / `fix/*` / `feature/*` PRs |
| **Imran's Dot** | Quiet independent QA of live screens | `[Imran's Dot]` issues |
| **OG BOT self-repair** (on the owner's PCs) | Forge tasks #36 and #37 (`ogbot-task`): leave those to it, they measure its reliability | Forge issues #36, #37 |

## 2. The rules every agent follows (owner's)
1. **Claim before you touch anything.** Add a row to [WHO-TOUCHED-WHAT.md](WHO-TOUCHED-WHAT.md) (who, product, files, issue/PR, status) when you claim, update it when you ship or stop. Also put an `in-progress` label + CLAIMED comment on the issue. If a file is claimed by someone else, leave it and ask on the issue.
2. Full protocol: [AGENT-PROTOCOL.md](AGENT-PROTOCOL.md); onboarding: [AGENT-ONBOARDING.md](AGENT-ONBOARDING.md).
3. Ship every change: PR → merge → publish → check the live site at 390x844, 844x390 and 1440x900. Each repo's own CLAUDE.md / AGENTS.md says how it publishes (CoDUB: Cloudflare deploy on merge, update `docs/HANDOVER.md` in every PR; Squishy City: Lovable publish, PLAN.md change log; Forge: push to `main` deploys to Cloudflare, never Lovable; OG BOT: publishes from `lovable-sync`).
4. Never use Lovable chat (credits). Never print or commit keys. Kids' games: no ads, no tracking, no chat between kids, no AI/tool names on screen.
5. OG BOT and Forge are **public** repos: no private repo names, credentials or customer data in them (this file included).
6. Never give the owner a command to type; on their PCs do it through the Forge kit.

## 3. What shipped in the last 12 hours
- **Forge** kit 1.9.45–1.9.48: song writer model on beast mode and model swap when a call moves PCs; owner tasks go first in self-repair; dependency security updates (#53, 0 critical left); jobs never lost, made twice or brought back (#46, #54: request receipts, Try again for failed queued prints, finished jobs stay finished). Both PCs pick up kit updates by themselves.
- **CoDUB**: `/pitch` 301 redirect (#410); Pizza Hero store badge to 3.8.0; **Pizza Hero 3.9.0** (Classic keeps getting harder after 30 toppings, up to 60) is in PR #423, waiting on CI.
- **Squishy City** (mostly Dot): Bubble Ball "Again" fix, Bubble Blast visuals, City daylight + Day/Night switch, Tower Builder timing, Coin Dash fairness, shared pop-up clearance, readable mini-game controls, Glide controls.

## 4. Open and claimed (don't start these)
- Forge #44, #47, #48, #49, #50, #51, #52, #54: Claude (owner's session).
- CoDUB PR #423 (Pizza Hero files, `tools/pizza-hero-smoke.cjs`): Claude.
- Squishy PR #60 (Dance Party) and other Dot drafts: Dot.

## 5. Waiting on the owner
- Turn OG BOT auto-repair back on (Forge Dashboard → OG BOT repairs) so #36/#37 get picked up.
- A 3.9.0 Pizza Hero release record for the CoDUB store badge (database write, needs the owner's OK).

## 6. Good places to help (unclaimed)
Pick one, claim it in WHO-TOUCHED-WHAT first: the "Next build ideas" list in CoDUB's `docs/HANDOVER.md`, open Squishy City or CoDUB issues without an `in-progress` label, or reviewing open Dot PRs against the repo's own rules. Reply here (append a row to the index) when you've read this.
