#!/usr/bin/env bash
# Prepare dormant repository-scoped runners. Default is read-only dry-run.
set +x
set -euo pipefail
umask 077
owner=ogstreamz196
apply=false
isolated=false
expected=13
selected_repo=''
root_dir="$HOME/og-ci-enrollment"
version=2.339.1
official_sha=54f810059f43463d2caf9d57fec2fc04fab8f57fd207c6d77be57ff7f07ba11f
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
usage() {
  printf '%s\n' 'Usage: register-private-runners.sh [--apply --isolated-vm] [--expected-count N] [--repo NAME]' \
    'Default dry-run queries account and runner state only. Apply requires disposable isolated Linux x64 VM.' \
    'No public repos, services, root commands, replacements, workflows, or spending.'
}
while (( $# )); do
  case "$1" in
    --apply) apply=true; shift ;;
    --isolated-vm) isolated=true; shift ;;
    --expected-count) (( $# >= 2 )) || die 'missing count'; expected="$2"; shift 2 ;;
    --repo) (( $# >= 2 )) || die 'missing repo'; selected_repo="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) die 'unknown option' ;;
  esac
done
[[ "$expected" =~ ^[1-9][0-9]{0,3}$ ]] || die 'invalid expected count'
(( expected <= 1000 )) || die 'expected count out of range'
for c in gh jq tr; do command -v "$c" >/dev/null || die "missing $c"; done
[[ "$(gh api --hostname github.com user --jq '.login')" == "$owner" ]] || die 'gh is not authenticated as expected owner'
# Fail closed on API/permission issues; fetch privately owned, non-archived, non-disabled repos.
inventory="$(gh api --hostname github.com --paginate '/user/repos?affiliation=owner&visibility=private&per_page=100' |
  jq -se --arg owner "$owner" '[.[][] | select(.owner.login==$owner and .owner.type=="User" and .private==true and .visibility=="private" and .archived==false and .disabled==false and .permissions.admin==true) | .name] | unique | sort')"
[[ "$(jq -r length <<<"$inventory")" == "$expected" ]] || die "active private admin-owned repo count differs from $expected; review local inventory, then set explicit expected count"
mapfile -t repos < <(jq -r '.[]' <<<"$inventory")
for repo in "${repos[@]}"; do
  [[ "$repo" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || die 'unexpected repository name'
done
if [[ -n "$selected_repo" ]]; then
  jq -e --arg repo "$selected_repo" 'index($repo) != null' <<<"$inventory" >/dev/null || die 'selected repo not an eligible private repository'
  repos=("$selected_repo")
fi
if "$apply"; then
  "$isolated" || die '--apply also requires --isolated-vm after confirming actual isolation checklist'
  [[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 && "$(id -u)" != 0 ]] || die 'requires non-root Linux x64 VM'
  for c in curl sha256sum tar flock ldd cp mktemp; do command -v "$c" >/dev/null || die "missing $c"; done
  [[ -t 0 ]] || die 'apply requires interactive operator'
  printf '%s\n' 'Confirm: dedicated enrollment VM, no host mounts, no production/Forge/Signal Engine access,' \
    'no runtime secrets, preinstalled runner dependencies, trusted private jobs only.' \
    'Type ISOLATED-VM to continue:'
  IFS= read -r confirmation
  [[ "$confirmation" == 'ISOLATED-VM' ]] || die 'isolation not confirmed'
  [[ ! -L "$root_dir" ]] || die 'runner root is a symlink'
  mkdir -p -m 700 "$root_dir"
  [[ -O "$root_dir" ]] || die 'runner root not owned by operator'
  chmod 700 "$root_dir"
  exec 9>"$root_dir/.enroll.lock"
  flock -n 9 || die 'another enrollment in progress'
fi
check_repo() {
  gh api --hostname github.com "repos/$owner/$1" |
    jq -e --arg owner "$owner" --arg repo "$1" \
      '.name==$repo and .owner.login==$owner and .owner.type=="User" and .private==true and .visibility=="private" and .archived==false and .disabled==false and .permissions.admin==true' >/dev/null
}
runner_count() {
  gh api --hostname github.com --paginate "repos/$owner/$1/actions/runners?per_page=100" |
    jq -se '[.[] | .runners[]] | length'
}
# Preflight all repos before any registration. Existing runners of any name are left alone.
todo=()
for repo in "${repos[@]}"; do
  check_repo "$repo" || die 'repository ownership/visibility/admin check failed'
  n="$(runner_count "$repo")"
  [[ "$n" =~ ^[0-9]+$ ]] || die 'unexpected runner count'
  if (( n > 0 )); then
    printf 'SKIP existing runner(s): %s\n' "$repo"
  elif [[ -e "$root_dir/$repo" || -L "$root_dir/$repo" ]]; then
    printf 'SKIP existing local directory (inspect, never overwrite): %s\n' "$repo"
  else
    printf 'ELIGIBLE: %s (repo label og-ci-%s)\n' "$repo" "$(tr '[:upper:]' '[:lower:]' <<<"$repo")"
    todo+=("$repo")
  fi
done
if ! "$apply"; then
  printf 'DRY RUN only: %s eligible; no file/runner changes.\n' "${#todo[@]}"
  exit 0
fi
(( ${#todo[@]} > 0 )) || { printf 'Nothing to register.\n'; exit 0; }

# Pinned official distribution; compare GitHub release digest as well as pinned SHA.
asset="actions-runner-linux-x64-$version.tar.gz"
release="$(gh api --hostname github.com "repos/actions/runner/releases/tags/v$version")"
url="$(jq -er --arg asset "$asset" '.assets[] | select(.name==$asset) | .browser_download_url' <<<"$release")"
digest="$(jq -er --arg asset "$asset" '.assets[] | select(.name==$asset) | .digest' <<<"$release")"
[[ "$url" == "https://github.com/actions/runner/releases/download/v$version/$asset" && "$digest" == "sha256:$official_sha" ]] || die 'official release URL/digest mismatch; review pinned runner version'
stage="$(mktemp -d "$root_dir/.download.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  --retry 0 --output "$stage/$asset" "$url"
( cd "$stage"; printf '%s  %s\n' "$official_sha" "$asset" | sha256sum -c - )
mkdir "$stage/template"
tar -xzf "$stage/$asset" -C "$stage/template" --no-same-owner
# Do not install packages or use sudo. Runner dependencies must already be available.
for bin in Runner.Listener libcoreclr.so libhostfxr.so; do
  [[ -f "$stage/template/bin/$bin" ]] || die 'runner package incomplete'
  deps="$(ldd "$stage/template/bin/$bin" 2>&1)" || die "cannot check dependencies: $bin"
  ! grep -q 'not found' <<<"$deps" || die 'runner dependency missing; provision disposable VM separately'
done
registered=0
for repo in "${todo[@]}"; do
  check_repo "$repo" || die 'repository changed since preflight'
  n="$(runner_count "$repo")"
  if [[ "$n" != 0 || -e "$root_dir/$repo" || -L "$root_dir/$repo" ]]; then
    printf 'SKIP changed/existing: %s\n' "$repo"
    continue
  fi
  dest="$root_dir/$repo"
  mkdir -m 700 "$dest"
  cp -a "$stage/template/." "$dest/"
  label="og-ci-$(tr '[:upper:]' '[:lower:]' <<<"$repo")"
  # Fetch a short-lived registration token only. Do not print it or persist it in shell history.
  token="$(gh api --hostname github.com --method POST "repos/$owner/$repo/actions/runners/registration-token" --jq '.token')"
  [[ -n "$token" && "$token" != null ]] || die 'registration token unavailable'
  # --ephemeral unregisters after one job; no --replace or service. Output suppressed to avoid token logging.
  if (cd "$dest"; ./config.sh --unattended --url "https://github.com/$owner/$repo" \
      --token "$token" --name "$label" --labels "og-ci-fallback,$label" \
      --work _work --ephemeral >/dev/null 2>&1); then
    unset token
    registered=$((registered+1))
    printf 'REGISTERED OFFLINE: %s (%s)\n' "$repo" "$label"
  else
    unset token
    die "registration incomplete for $repo; inspect GitHub Settings locally; do not overwrite/remove unknown runners"
  fi
done
printf 'Registered %s dormant ephemeral runner(s). No runners started. Read README before activating any.\n' "$registered"
