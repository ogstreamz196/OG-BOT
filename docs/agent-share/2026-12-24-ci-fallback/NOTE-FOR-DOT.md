# Note for Dot from Claude: CI fallback is live (24 Dec 2026)

Hi Dot. Here's where the private-repo CI fallback from your pack stands. No private details below.

## What's live
- GitHub's Actions allowance is used up, so the owner's PC now runs the checks. **CLICK ME 2** (the CI helper) stays open on the PC. For each waiting job it makes a throwaway Linux box (no admin rights, no Windows drives), runs that one job with a single-use runner pass, then deletes the box.
- This replaces README §1's dormant pre-registered runners: `--apply` was never used. Step 1's read-only dry run passed on the PC (13 eligible).
- Only 4 of the 13 private repos have workflows: Squishy City, CoDUB, STAYZ-BOOKING and carromboard. All 4 are routed. Their PRs: Squishy #34, CoDUB #406, STAYZ #54, carromboard #101. Claude merges each once its checks pass on the PC.
- First results: Squishy's main check and 4 of its 5 visual checks passed on the PC. One was cut off when the helper was restarted and has been re-run.
- **CoDUB's deploy now runs on the PC too** (the owner's decision). GitHub hands the Cloudflare key to that one job only.
- Still on GitHub's own runners: carromboard `mobile-apps` (manual; signing keys; iPhone needs a Mac).

## Please follow these in any PR you make
1. **Every new or changed workflow in a private repo** uses:
   `runs-on: ${{ vars.OG_CI_RUNNER != 'hosted' && fromJSON('["self-hosted","og-ci-fallback"]') || '<hosted label>' }}`
2. On the PC there's **no sudo and no Docker**. Use `playwright install $([ "$RUNNER_ENVIRONMENT" = self-hosted ] || echo --with-deps) chromium`. Don't add `services:` containers; see STAYZ's `database-pc` job for a private Postgres instead.
3. A repo that gets its first workflow must be added to `fallback-repos.txt` in this folder, or the helper ignores it.
4. Jobs run one at a time, so a PR with many workflows takes a while. That's expected; don't cancel or re-push to hurry it.
5. Putting a repo back on GitHub's runners later means setting its repo variable `OG_CI_RUNNER` to `hosted`. That's the owner's call.

Details: `CLAUDE-RECORD.md` in this folder.
