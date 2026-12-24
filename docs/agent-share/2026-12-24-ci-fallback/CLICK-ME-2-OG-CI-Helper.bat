@echo off
REM ================================================================
REM  CLICK ME 2: OG CI helper. Leave this window open.
REM  Runs your private repos' GitHub checks on this PC, one job at a
REM  time, while GitHub's own runners are unavailable.
REM  For each waiting job it makes a brand-new Linux box (no admin
REM  rights, no Windows drives, no Windows programs), runs that ONE
REM  job with a single-use GitHub pass, then deletes the box.
REM  Only repos you switched to the fallback, only runs started by you.
REM  Close this window (or press Ctrl+C) to stop. Nothing stays running.
REM  Needs CLICK ME 1 (the og-ci-enroll box) done first.
REM ================================================================
setlocal
title OG CI helper - running jobs on this PC (close to stop)
set WSL_UTF8=1
set E=og-ci-enroll
set J=og-ci-job
set HOME_DIR=%LOCALAPPDATA%\og-ci-fallback
set UBU=%HOME_DIR%\ubuntu-24.04-wsl.rootfs.tar.gz
set TPL=%HOME_DIR%\og-ci-job-template.tar
set PK=/home/ci/og-ci-pack
set SRC=repos/ogstreamz196/og-bot/contents/docs/agent-share/2026-12-24-ci-fallback/

wsl -l -q | findstr /x /c:"%E%" >nul
if errorlevel 1 (
  echo  Run CLICK ME 1 first: the og-ci-enroll box is missing.
  goto fail
)

echo  [1/3] Getting the latest helper scripts...
wsl -d %E% -u ci --exec bash -lc "set -e; umask 077; mkdir -p %PK%; cd %PK%; for f in og-ci-next.sh job-box-setup.sh fallback-repos.txt; do gh api -H 'Accept: application/vnd.github.raw' '%SRC%'$f'?ref=shared/dot-claude' > $f.new; mv $f.new $f; done; bash -n og-ci-next.sh; bash -n job-box-setup.sh; echo '     scripts OK'"
if errorlevel 1 goto fail

call :ensure_template
if errorlevel 1 goto fail

:ready
echo  [3/3] Watching for jobs (checks every minute). Leave this window open.
set N=0
:loop
set /a N=N %% 15
if %N%==0 wsl -d %E% -u ci --exec bash -lc "cd %PK% && for f in og-ci-next.sh job-box-setup.sh fallback-repos.txt; do gh api -H 'Accept: application/vnd.github.raw' '%SRC%'$f'?ref=shared/dot-claude' > $f.new 2>/dev/null && { [ ${f##*.} != sh ] || bash -n $f.new; } && mv $f.new $f || rm -f $f.new; done; bash og-ci-next.sh sync"
if %N%==0 call :ensure_template
set /a N=N+1
set REPO=
for /f "delims=" %%r in ('wsl -d %E% -u ci --exec bash %PK%/og-ci-next.sh find 2^>nul') do set REPO=%%r
if not defined REPO (
  timeout /t 60 /nobreak >nul
  goto loop
)
echo.
echo  %date% %time:~0,8%  Job waiting in %REPO%: fresh box, one job...
wsl --unregister %J% >nul 2>&1
wsl --import %J% "%HOME_DIR%\job" "%TPL%" --version 2 >nul
if errorlevel 1 (
  echo  Could not make the job box. Trying again in a minute.
  timeout /t 60 /nobreak >nul
  goto loop
)
set TRIES=0
:waitbox
wsl -d %J% -u root --exec true >nul 2>&1
if not errorlevel 1 goto boxok
set /a TRIES=TRIES+1
if %TRIES% GEQ 10 (
  echo  The job box did not start. Trying again in a minute.
  wsl --unregister %J% >nul 2>&1
  timeout /t 60 /nobreak >nul
  goto loop
)
timeout /t 3 /nobreak >nul
goto waitbox
:boxok
REM Set the box clock from Windows: GitHub rejects runners whose clock is off.
set NOW=
for /f "delims=" %%t in ('powershell -NoProfile -Command "[DateTime]::UtcNow.ToString('yyyy-MM-dd HH:mm:ss')"') do set NOW=%%t
if defined NOW wsl -d %J% -u root --exec date -u -s "%NOW%" >nul
wsl -d %E% -u ci --exec bash %PK%/og-ci-next.sh jit %REPO% | wsl -d %J% -u runner --exec bash /home/runner/run-one.sh
echo  %date% %time:~0,8%  Job finished in %REPO%. Deleting the box.
wsl --terminate %J% >nul 2>&1
wsl --unregister %J% >nul 2>&1
goto loop

REM Builds the job-box template when it is missing or job-box-setup.sh has changed.
:ensure_template
set NEWSHA=
set OLDSHA=
for /f "tokens=1" %%h in ('wsl -d %E% -u ci --exec sha256sum %PK%/job-box-setup.sh') do set NEWSHA=%%h
if not defined NEWSHA exit /b 1
if exist "%HOME_DIR%\template.sha" set /p OLDSHA=<"%HOME_DIR%\template.sha"
if exist "%TPL%" if "%NEWSHA%"=="%OLDSHA%" exit /b 0
echo  [2/3] Building the job-box template (about 5 minutes)...
if not exist "%UBU%" (
  echo  Ubuntu download missing: run CLICK ME 1 again first.
  exit /b 1
)
wsl --unregister og-ci-template >nul 2>&1
wsl --import og-ci-template "%HOME_DIR%\template" "%UBU%" --version 2
if errorlevel 1 exit /b 1
wsl -d %E% -u ci --exec cat %PK%/job-box-setup.sh | wsl -d og-ci-template -u root --exec bash -s
if errorlevel 1 (
  wsl --unregister og-ci-template >nul 2>&1
  exit /b 1
)
wsl --terminate og-ci-template
if exist "%TPL%" del "%TPL%"
wsl --export og-ci-template "%TPL%"
if errorlevel 1 exit /b 1
wsl --unregister og-ci-template >nul
echo %NEWSHA%>"%HOME_DIR%\template.sha"
exit /b 0

:fail
echo.
echo  Something went wrong (see above). Send Claude a photo of this window.
pause
exit /b 1
