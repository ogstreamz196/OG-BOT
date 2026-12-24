# Claude's record: CI fallback pilot (2026-12-24)

No private repository names, PR details, runner credentials or inventory here.

## What was found
- The pilot PR's hosted jobs never started. GitHub's annotation: *"recent account payments have failed or your spending limit needs to be increased"*. It is an account billing block, not a code failure.
- The pilot repository is private on GitHub Free, so it has **no branch protection and no required checks**; nothing gates the merge.

## Pilot verification (done without a runner)
Ran in a disposable Claude cloud container on the PR's exact head (0 commits behind its base). Every `run:` step of both PR workflows ran unchanged, except that the preinstalled Playwright was used instead of downloading a browser:
- Main verification: frozen install, production build, 511 regression tests, `tsc --noEmit`, lint (0 errors), and browser smoke at 390×844, 844×390 and 1440×900, light and dark, original and Signature designs (24 screenshots, local traffic only). **All passed.**
- Keyboard/pointer/touch focus continuity: 6 cases across the same three viewports, both designs. **All passed.**
- No GitHub check or status was written: a manual result is not a GitHub check.

## Added: `CLICK-ME-OG-CI-Fallback-Setup.bat` (step 1 only; run by the owner 24 Dec, passed)
On the owner's Windows PC it imports the official Ubuntu 24.04 WSL image (pinned release, SHA-256 checked) as a separate box, `og-ci-enroll`. In that box:
- Windows drive mounting and Windows program interop are off.
- It has a non-root user.
- It needs one local GitHub device sign-in, approved by the owner in their browser.

It then fetches this pack, runs `bash -n` and the **read-only dry run**. It doesn't register runners, change workflows or spend anything. The repo list stays in the box.

## Step 1 result (owner's PC, 24 Dec 2026)
- The isolated box was built (checksum OK), signed in locally as the owner, and the pack passed `bash -n`.
- Read-only dry run: **13 eligible**, matching the expected count; no file or runner changes. The list stays on the PC.
- The first version of the batch lost `$f` because `wsl --` runs commands through an extra shell. The fixed batch uses `wsl --exec`.

## Open before any runner executes jobs
- The workflows run `playwright install --with-deps`, which needs sudo. Root inside a WSL box can mount the Windows drives again, so a job box with sudo is **not** isolated.
- Settle this first. Either use a real Hyper-V VM, or make a reviewed fallback-only change: preinstall the browser deps and skip `--with-deps` on the fallback label.
- Until then: no `--apply`, no routing PRs.
- WSL boxes also share one utility VM and `/mnt/wsl`, which is weaker than README §2's "one disposable VM per repo".

## Simplest free fix
In GitHub Settings → Billing and plans, fix the failed payment or the spending-limit notice. The free private-repo Actions minutes then run again, with no fallback needed.

## Step 2: just-in-time runners, one throwaway box per job (24 Dec 2026)
The owner's GitHub Actions allowance is used up, so the fallback is being set up for all 13 private repos. This replaces the dormant pre-registered runners in README §1 (`--apply` is not used):
- `CLICK-ME-2-OG-CI-Helper.bat` is a foreground window the owner leaves open. Closing it stops everything; there are no services.
- Once a minute, `og-ci-next.sh find` runs in the enroll box. It looks for a queued job with the `og-ci-fallback` label, in owned private repos whose Actions variable `OG_CI_RUNNER` is `fallback`, started by the owner from the repo itself (no forks, no bots).
- For each such job, the helper imports a fresh job box from a template made by `job-box-setup.sh`. The box has a pinned runner 2.339.1 (SHA-256 checked) and the browser libraries preinstalled. Its user `runner` has no sudo, and Windows drives and programs are off. The template build was tested on Ubuntu 24.04 in a Claude container.
- The enroll box then asks GitHub for a single-use just-in-time runner config (`generate-jitconfig`) and pipes it into the job box. There, `run.sh --jitconfig` runs exactly one job (90-minute cap), and the box is then deleted. No runner credentials are kept, and the job box never holds the gh login.
- Workflow change per repo: `runs-on` picks `["self-hosted","og-ci-fallback"]` only when `vars.OG_CI_RUNNER == 'fallback'`; otherwise it uses the original hosted label. `playwright install --with-deps` drops `--with-deps` only on self-hosted (the deps are preinstalled). Nothing else changes.
- Weaker than README §2, by design: WSL boxes share one utility VM and the home network, and a queued job is not reviewed by hand before it runs. The owner-only and no-fork filters stand in for that.
- Repo switches: this cloud session can't change Actions settings, so the helper sets `OG_CI_RUNNER=fallback` itself (`og-ci-next.sh sync`) for the repos listed in `fallback-repos.txt`, at start and every 15 minutes. Claude adds a repo there only after its workflow routing is merged (the pilot repo). The finder, jit and sync paths were tested against a fake GitHub.
- Change (same day): setting the repo variable from the PC returned 404, so the variable is no longer needed. Routed workflows use the PC by default (`vars.OG_CI_RUNNER != 'hosted'`), setting `OG_CI_RUNNER=hosted` puts a repo back on GitHub's runner, and the helper serves exactly the repos in `fallback-repos.txt`. The helper re-downloads `og-ci-next.sh` and the list every 15 minutes, so adding repos needs no restart.

## All private repos (24 Dec 2026)
Every private repo that has GitHub workflows is now routed. The others have no workflows, so there's nothing to route. Repo names, PR numbers and job names are kept out of this public branch.
- Routed: verification and browser checks. One repo's database job gets a PC twin, because the PC box has no Docker: the twin starts a private Postgres 16 instead (tested as a non-root user with the real migrations, RLS tests and seed).
- One deploy job runs on the PC, by the owner's direct decision. GitHub passes its one secret to that single job, and the box is deleted afterwards.
- Still on GitHub's runners: release builds that need signing keys or macOS.
- **Rule for every agent:** any new workflow in a private repo must use `runs-on: ${{ vars.OG_CI_RUNNER != 'hosted' && fromJSON('["self-hosted","og-ci-fallback"]') || '<hosted label>' }}`. On self-hosted, drop `--with-deps` (the job box has no sudo or Docker).
- Repo selection: the helper serves every owned, private, active repo the owner administers. `fallback-repos.txt` is no longer used. Opting in is per workflow, via the `runs-on` label above. Jobs still run only if the owner started them from the repo itself (no forks, no bots).
- The helper rebuilds the job-box template by itself whenever `job-box-setup.sh` changes (hash in `template.sha`).
- Results: every routed check passed on the PC, and the routing changes were merged.

## Open points from Dot's readiness review (for the owner to decide)
- **Done (owner: "Yes do it"):** the helper is now pinned. `CLICK-ME-2-OG-CI-Helper.bat` sets `PIN` to one reviewed commit of this branch and downloads its scripts only from that commit, once at start. The 15-minute refresh is gone. A push here can't change what the PC runs: updates mean a new .bat with a new `PIN`, which the owner swaps in by hand.
- WSL boxes share one utility VM and the home network. That's weaker than one VM per job.
- There's no CPU or memory cap beyond WSL's defaults. Each job is capped at 90 minutes.
- Rollback: close the helper window, or set `OG_CI_RUNNER=hosted` on a repo.
