#!/usr/bin/env bash
# Runs once as root in a fresh Ubuntu 24.04 box to make the job-box template. No secrets, no GitHub login.
# The job user "runner" gets no sudo; Windows drives and Windows programs are switched off.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
v=2.339.1
sha=54f810059f43463d2caf9d57fec2fc04fab8f57fd207c6d77be57ff7f07ba11f
apt-get update -qq
apt-get install -y -qq curl jq git ca-certificates tar unzip zip xz-utils libicu74 libkrb5-3 zlib1g \
  libasound2t64 libatk-bridge2.0-0t64 libatk1.0-0t64 libatspi2.0-0t64 libcairo2 libcups2t64 libdbus-1-3 libdrm2 \
  libgbm1 libglib2.0-0t64 libnspr4 libnss3 libpango-1.0-0 libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 \
  libxfixes3 libxkbcommon0 libxrandr2 libfontconfig1 libfreetype6 fonts-liberation fonts-noto-color-emoji \
  fonts-freefont-ttf xfonts-scalable postgresql-16 postgresql-client-16 >/dev/null
id runner >/dev/null 2>&1 || useradd -m -s /bin/bash runner
f=/tmp/actions-runner.tgz
curl -fsSL --proto '=https' -o "$f" "https://github.com/actions/runner/releases/download/v$v/actions-runner-linux-x64-$v.tar.gz"
echo "$sha  $f" | sha256sum -c --quiet
rm -rf /home/runner/actions-runner && mkdir -p /home/runner/actions-runner
tar -xzf "$f" -C /home/runner/actions-runner --no-same-owner && rm -f "$f"
cat > /home/runner/run-one.sh <<'RUN'
#!/usr/bin/env bash
# Reads one just-in-time runner config on stdin, runs exactly one job, then exits.
set -euo pipefail
IFS= read -r jit || exit 1
[[ -n "$jit" ]] || exit 1
cd "$HOME/actions-runner"
exec timeout 90m ./run.sh --jitconfig "$jit"
RUN
chmod 755 /home/runner/run-one.sh
chown -R runner:runner /home/runner
if ldd /home/runner/actions-runner/bin/Runner.Listener | grep -q 'not found'; then echo 'runner dependency missing' >&2; exit 1; fi
printf '[automount]\nenabled=false\nmountFsTab=false\n[interop]\nenabled=false\nappendWindowsPath=false\n[user]\ndefault=runner\n' > /etc/wsl.conf
apt-get clean
echo '     job-box template ready'
