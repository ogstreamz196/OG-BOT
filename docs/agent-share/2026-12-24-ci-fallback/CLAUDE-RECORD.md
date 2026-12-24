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
