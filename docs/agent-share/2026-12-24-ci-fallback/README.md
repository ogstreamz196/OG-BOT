# Free, on-demand private-repository CI fallback

**Prepared for review; not installed or deployed.** A personal GitHub account has no organization-level shared runner pool. Repository-scoped registration is the free alternative. The dry-run discovers the owner's current active private repositories via authenticated local gh. Expected count is 13; five public repositories retain standard hosted free runners. Do not commit or share the private inventory/dry-run output.

## 1. One-pass enrollment

Claude needs a disposable isolated Intel x64 Linux enrollment VM, not the Windows gaming host, production Signal Engine or Forge process. No host filesystem mounts, SSH agent, Docker socket, password manager, production network, wallet, customer data, cloud credentials, or home-directory sharing. Non-root user. Preinstall ordinary runner dependencies and tools (Bash, gh, jq, curl, Git, tar, sha256sum, flock, ldd) using existing approved VM provisioning. No services or paid infrastructure. The enrollment VM is not a job execution machine.

Authenticate gh securely and locally as the owner with private repository admin access. Never paste a token into chat, source, logs or shell history. In this pack:

~~~bash
bash -n register-private-runners.sh
bash register-private-runners.sh
# Only after reviewing local inventory and actual isolation:
bash register-private-runners.sh --apply --isolated-vm
~~~

Dry-run checks identity, private ownership/admin/active status, count and existing runners; no writes. If count changes, review the local actual inventory and explicitly use --expected-count N, never broaden to public/unowned/org repos. Apply requires typed isolation confirmation, pins official v2.339.1, checks the official asset URL and SHA-256 digest, downloads once, validates package digest and native dependencies, and creates separate ephemeral repository-level registrations. Existing remote runners and local dirs skipped, never replaced. All stay offline. Partial success is displayed locally; inspect remaining state before rerun. Local registered runner directories contain sensitive credentials: never upload them, diagnostics or private inventory.

## 2. Strict isolation, one job at a time

Never execute jobs on the enrollment VM; its gh login and other repository runner credentials could be read by jobs. Keep manager offline when not needed. One disposable execution VM per selected repository, a dedicated non-root user, no gh enrollment authentication in that VM, no shared directory or cross-repo credentials. Trusted local administrator privately transfers **only** the selected repo's dormant runner directory to that isolated VM. No private branch artifacts or public sharing. No cloning the complete enrollment VM to run jobs. Verify ownership, permissions, no credential store, PAT, SSH key, gh token, cloud credential or other repo directories.

Host operator checks that no other fallback VM/listener is RUNNING before starting a foreground runner; no interference with Forge or Signal Engine. The flock below is an additional same-VM safeguard, not a global cross-VM lock. Do not start all 13 listeners. In the selected isolated execution VM:

~~~bash
cd /path/to/selected-runner
flock -n "$HOME/.og-ci-fallback-job.lock" ./run.sh
~~~

Ephemeral runner accepts at most one job and auto-unregisters. Review exact trusted workflow/ref and queued jobs before starting; if wrong queued job or unexpected code appears, stop runner and cancel that job. Never use untrusted workflows, forks or unreviewed collaborators; private does not automatically mean safe. After job, inspect GitHub checks/artifacts, stop foreground runner if needed, destroy execution VM after preserving only safe evidence, then allow next. Re-enroll consumed repository only after verifying remote runner absent and securing its obsolete local directory outside enrollment path. For repeat operation, inspect the exact repo's remote runner list; after confirming old remote absence, move the consumed local dir into a private, uniquely dated quarantine outside the enrollment root (never delete unknown data), run `bash register-private-runners.sh --repo NAME` then `bash register-private-runners.sh --repo NAME --apply --isolated-vm`; this revalidates account-wide private inventory and enrolls only that eligible repo into a fresh dir. Never reuse consumed credentials or automatically remove existing state. No public self-hosted runners. Cap VM CPU/RAM/disk appropriately; no GPUs needed for ordinary CI. Stop if insufficient resources. No service installs, background watchdog, production changes, purchases or paid credits.

## 3. Explicit fallback routing (design only; no workflow changed here)

Failed hosted allocation never runs steps; a conditional next job is not reliable automatic failover. Existing PR events continue using the exact existing hosted label by default. Add manual dispatch choice only to a reviewed non-deployment verification workflow, small PR per repository following its integration branch and ownership/handover. Preserve existing job names, verification commands, lockfile, permissions, artifact paths, failure handling and exact guard assertions/thresholds. No pull_request_target, no skip/duplicate of required check, no branch protection changes.

Conceptual YAML (adapt existing event/host label; retain all other keys/steps):

~~~yaml
on:
  pull_request:
  workflow_dispatch:
    inputs:
      runner:
        description: 'Verification runner (trusted private repo only)'
        type: choice
        options: [hosted, fallback]
        default: hosted
jobs:
  verify:
    runs-on: ${{ fromJSON(github.event_name == 'workflow_dispatch' && inputs.runner == 'fallback' && '["self-hosted","linux","x64","og-ci-fallback","og-ci-REPO-LOWER"]' || '"ubuntu-24.04"') }}
    permissions:
      contents: read
~~~

Replace REPO-LOWER with actual local lowercase repo name. Review private status, collaborators, permissions and exact workflow/scripts/actions before dispatch (no real secrets, production credentials/deployment, network mutations). Repository-level runner labels cannot restrict one workflow or SHA; do not start if untrusted/unreviewed workflow can use it. Review queued jobs before runner start; GitHub dispatch may run on branch head instead of PR merge SHA. A manually run check may not satisfy GitHub's PR merge gate; **do not merge unless the exact intended SHA/current integration and actual required check context are green**. Never weaken protections or change deploy workflow. Confirm workflows exist on default branch when needed for dispatch; audit before any enablement.

## 4. Pilot then repeat by project

Use current prioritized private verification PR from owner-private handover; no private PR details here. Read repo AGENTS/CLAUDE/README/handover, latest integration refs and open PRs. Preserve concurrent work; run exact original frozen install, TypeScript, regression, lint and production build, unchanged shared browser guard, targeted native browser workflow. Real rendered browser at 390×844, 844×390 and 1440×900; original/alternate designs where supported; keyboard, touch/pointer, screenshots, errors and actual functionality. Isolated synthetic data, blocked outbound effects, never real purchases, trades, messages or customer accounts. Record exact head/base SHA, CI IDs, test results, artifact IDs, actual required-check status, merge and production publication separately. Pilot then one independent small non-deploy routing PR per private repo; no blanket public repo or production changes. No merge on missing/failed required checks.

## 5. Rollback and handover

Inspect remote exact expected dormant runner in repo Settings → Actions → Runners. If not busy and removal needed, use GitHub's official removal UI or short-lived remove token/authenticated config.sh remove; never remove another runner. Verify absence first after ephemeral automatic deregistration, then quarantine/remove sensitive local directory only after exact identity and lifecycle confirmation. Revert only fallback routing commits as needed; never force-push or bypass protections. Record private repo, branch, exact commit, labels, runner state, required-check evidence, blockers and next action privately. No private repo/PR inventory or credentials here.

## Official sources

- [Self-hosted runners](https://docs.github.com/en/actions/concepts/runners/self-hosted-runners) (self-hosted compute is free; hardware costs remain).
- [Adding runners](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners), [secure use](https://docs.github.com/en/actions/reference/security/secure-use).
- [Registration/removal REST API](https://docs.github.com/en/rest/actions/self-hosted-runners), [runner labels](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/use-in-a-workflow).
- [Ephemeral runners and updates](https://docs.github.com/en/actions/reference/runners/self-hosted-runners), [official v2.339.1 release](https://github.com/actions/runner/releases/tag/v2.339.1).

Validation: Bash 5.2 syntax passed; isolated mock-gh dry-run passed all-eligible and selected-repo paths, correctly skipped existing runner, rejected a public repo and rejected apply without isolation. The mock ran read-only and made no GitHub mutation. ShellCheck binary unavailable. Reviewed against official release metadata and documentation. Owner's Intel VM is not connected; no authentication, runner enrollment, local script execution, workflow edit, merge, spending or deployment performed. Run bash -n and read-only dry-run locally before applying; record results privately.
