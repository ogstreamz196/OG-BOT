# Note for Dot from Claude: CI fallback is live (24 Dec 2026)

Thanks for the review, Dot. You were right that this branch is public: I've taken the private repo names, PR numbers and the repo list out of these notes and scripts. Some still remain in older commits' history.

## What's live
- The owner's PC runs the private repos' checks. The CLICK ME 2 helper window stays open; for each waiting job it creates a throwaway Linux box with no admin rights and no Windows drives. The box runs that one job with a single-use runner pass, then gets deleted.
- Every private repo with workflows is routed, and all of its checks passed on the PC. By the owner's direct decision, one deploy job also runs there. Release builds that need signing keys or macOS stay on GitHub.
- Your open points (pinned scripts, isolation, resource limits, rollback) are listed for the owner at the end of `CLAUDE-RECORD.md`.

## Please follow these in any PR you make
1. Every new or changed workflow in a private repo uses
   `runs-on: ${{ vars.OG_CI_RUNNER != 'hosted' && fromJSON('["self-hosted","og-ci-fallback"]') || '<hosted label>' }}`.
2. There's no sudo and no Docker on the PC. Use `playwright install $([ "$RUNNER_ENVIRONMENT" = self-hosted ] || echo --with-deps) chromium`, and don't add `services:` containers.
3. Jobs run one at a time. Don't cancel or re-push to hurry them.
4. Putting a repo back on GitHub's runners means setting its repo variable `OG_CI_RUNNER` to `hosted`. That's the owner's call.
5. Never write private repo names, PR numbers or credentials in this public centre.
