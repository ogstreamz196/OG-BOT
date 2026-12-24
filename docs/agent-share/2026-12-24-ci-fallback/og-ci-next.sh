#!/usr/bin/env bash
# Runs in the og-ci-enroll box (owner's gh login). Never inside a job box.
#   find      -> prints the name of one owned private repo with a queued job for the og-ci-fallback label, or exits 3
#   jit REPO  -> prints a single-use just-in-time runner config for REPO (one job, then it is gone)
#   sync      -> refreshes the repo list and prints how many private repos are served
# Every owned private repo is served, and only runs started by the owner
# from the repo itself (no forks, no bots).
set -euo pipefail
owner=ogstreamz196
label=og-ci-fallback
cache="$HOME/.og-ci-repos"
[[ "$(gh api user --jq .login)" == "$owner" ]] || { echo 'gh is not signed in as the owner' >&2; exit 2; }
repos() {
  # Every owned, private, active repo the owner administers (refreshed every 10 minutes). No list is kept in the
  # public share: jobs still only run if they ask for the og-ci-fallback label, were started by the owner and come
  # from the repo itself (see find).
  if [[ ! -s "$cache" ]] || (( $(date +%s) - $(stat -c %Y "$cache") > 600 )); then
    gh api --paginate '/user/repos?affiliation=owner&visibility=private&per_page=100' \
      --jq '.[] | select(.private and .archived==false and .disabled==false and .permissions.admin==true) | .name' |
      grep -E '^[A-Za-z0-9][A-Za-z0-9._-]*$' > "$cache.tmp" || true
    mv "$cache.tmp" "$cache"
  fi
  cat "$cache"
}
case "${1:-}" in
  find)
    while IFS= read -r r; do
      [[ -n "$r" ]] || continue
      ids="$(gh api "repos/$owner/$r/actions/runs?status=queued&per_page=20" 2>/dev/null |
        jq -r --arg full "$owner/$r" --arg o "$owner" \
          '.workflow_runs[] | select(.head_repository.full_name==$full and .actor.login==$o and .triggering_actor.login==$o) | .id')" || continue
      for id in $ids; do
        if gh api "repos/$owner/$r/actions/runs/$id/jobs?filter=latest" 2>/dev/null |
          jq -e --arg l "$label" '[.jobs[] | select(.status=="queued" and ((.labels // []) | index($l)))] | length > 0' >/dev/null; then
          printf '%s\n' "$r"; exit 0
        fi
      done
    done < <(repos)
    exit 3 ;;
  jit)
    r="${2:-}"
    grep -qxF -- "$r" "$cache" || { echo 'not an owned private repo' >&2; exit 4; }
    gh api -X POST "repos/$owner/$r/actions/runners/generate-jitconfig" \
      -f name="og-ci-$(date +%Y%m%d-%H%M%S)" -F runner_group_id=1 -f work_folder=_work \
      -f 'labels[]=self-hosted' -f 'labels[]=Linux' -f 'labels[]=X64' -f "labels[]=$label" \
      --jq .encoded_jit_config ;;
  sync)
    rm -f "$cache"
    echo "     serving $(repos | wc -l) private repos" ;;
  *) echo 'usage: og-ci-next.sh find | jit REPO | sync' >&2; exit 64 ;;
esac
