@echo off
REM ================================================================
REM  CLICK ME: OG CI fallback, step 1 (safe, read-only)
REM  Builds an isolated Linux box (WSL, name og-ci-enroll) that cannot
REM  see your Windows files or run Windows programs, signs it in to
REM  GitHub (you approve once in your browser), then runs the
REM  READ-ONLY dry run. Nothing is registered, installed on Windows,
REM  paid for or changed on GitHub. Signal Engine, Forge and games are
REM  not touched. Safe to double-click again.
REM ================================================================
setlocal
title OG CI fallback - safe setup (read-only check)
set WSL_UTF8=1
set D=og-ci-enroll
set HOME_DIR=%LOCALAPPDATA%\og-ci-fallback
set TAR=%HOME_DIR%\ubuntu-24.04-wsl.rootfs.tar.gz
set URL=https://cloud-images.ubuntu.com/wsl/releases/24.04/20240423/ubuntu-noble-wsl-amd64-wsl.rootfs.tar.gz
set SHA=8251e27ffff381a4af5f41dcb94d867de3e0d9774a9241908ab34555d99315ea

echo.
echo  [1/5] Checking WSL (Windows Subsystem for Linux)...
wsl --status >nul 2>&1
if errorlevel 1 goto install_wsl
wsl --update >nul 2>&1

wsl -l -q | findstr /x /c:"%D%" >nul
if not errorlevel 1 goto have_distro

echo  [2/5] Downloading official Ubuntu 24.04 (about 350 MB, once)...
if not exist "%HOME_DIR%" mkdir "%HOME_DIR%"
if not exist "%TAR%" curl.exe -L --fail -o "%TAR%" "%URL%"
if errorlevel 1 goto fail
set H=
for /f "skip=1 delims=" %%h in ('certutil -hashfile "%TAR%" SHA256') do if not defined H set H=%%h
set H=%H: =%
if /i not "%H%"=="%SHA%" (
  echo  The download does not match Ubuntu's official checksum. Deleting it; double-click again.
  del "%TAR%"
  goto fail
)
wsl --import %D% "%HOME_DIR%\%D%" "%TAR%" --version 2
if errorlevel 1 goto fail

:have_distro
echo  [3/5] Preparing the box: tools, a normal user, Windows drives and programs switched off...
wsl -d %D% -u root --exec bash -c "set -e; export DEBIAN_FRONTEND=noninteractive; apt-get update -qq; apt-get install -y -qq jq curl git ca-certificates util-linux coreutils tar libicu74 libkrb5-3 zlib1g >/dev/null; apt-get install -y -qq gh >/dev/null 2>&1 || { apt-get install -y -qq software-properties-common >/dev/null; add-apt-repository -y universe >/dev/null; apt-get update -qq; apt-get install -y -qq gh >/dev/null; }; id ci >/dev/null 2>&1 || useradd -m -s /bin/bash ci; printf '[automount]\nenabled=false\nmountFsTab=false\n[interop]\nenabled=false\nappendWindowsPath=false\n[user]\ndefault=ci\n' > /etc/wsl.conf; echo '     box ready'"
if errorlevel 1 goto fail
wsl --terminate %D% >nul 2>&1

echo  [4/5] GitHub sign-in for the box (only the first time).
echo        If asked: choose GitHub.com, HTTPS, "Login with a web browser".
echo        It shows a code. Open https://github.com/login/device in your browser,
echo        type the code and approve. Never paste the code or any token into chat.
wsl -d %D% -u ci --cd ~ --exec bash -lc "gh auth status -h github.com >/dev/null 2>&1 || gh auth login -h github.com -p https -w"
if errorlevel 1 goto fail

echo  [5/5] Read-only dry run (changes nothing)...
wsl -d %D% -u ci --cd ~ --exec bash -lc "set -e; umask 077; mkdir -p ~/og-ci-pack; cd ~/og-ci-pack; for f in README.md register-private-runners.sh; do gh api -H 'Accept: application/vnd.github.raw' 'repos/ogstreamz196/og-bot/contents/docs/agent-share/2026-12-24-ci-fallback/'$f'?ref=shared/dot-claude' > $f; done; bash -n register-private-runners.sh && echo '     script syntax OK'; bash register-private-runners.sh 2>&1 | tee dry-run-private.txt"

echo.
echo  ================================================================
echo   Done. Tell Claude ONLY the last line above (DRY RUN: N eligible,
echo   or the ERROR line). The repo list stays on this PC, inside the box.
echo   Nothing has been registered yet.
echo  ================================================================
pause
exit /b 0

:install_wsl
echo  WSL is not installed. Windows will ask for permission to install it.
powershell -NoProfile -Command "Start-Process wsl -ArgumentList '--install','--no-distribution' -Verb RunAs -Wait"
echo  When it finishes, RESTART the PC, then double-click this file again.
pause
exit /b 0

:fail
echo.
echo  Something went wrong (see above). Send Claude a photo of this window.
pause
exit /b 1
