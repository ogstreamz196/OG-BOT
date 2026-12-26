@echo off
setlocal
rem OG SIGNAL ENGINE: read-only review for OG-BOT PR 681. Double-click on the Intel PC.
rem It only READS the engine's databases. It places, changes and closes nothing, restarts nothing and changes no settings.
rem The result is saved on the Desktop as OG-REVIEW-681.txt (totals only, no tickets or account numbers).
title OG REVIEW 681 (read-only)
set "REF=claude/intel-review-681"
set "RAW=https://raw.githubusercontent.com/ogstreamz196/og-bot/%REF%/tools/signal-review"
set "WORK=%TEMP%\og-review-681"
set "OUT=%USERPROFILE%\Desktop\OG-REVIEW-681.txt"
set "NODE=%ProgramFiles%\nodejs\node.exe"
set "STATUS=%ProgramData%\OG-SIGNAL-ENGINE\status.json"
set "CUTOFF=2026-12-20T00:00:00Z"
set "UNTIL=2026-12-25T00:00:00Z"

if not exist "%NODE%" ( echo Node.js not found at "%NODE%". & pause & exit /b 1 )
"%NODE%" -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)"
if errorlevel 1 ( echo This needs Node.js 22.13 or newer. & "%NODE%" --version & pause & exit /b 1 )

rem The data folder the engine's installer recorded (falls back to C:\OG-SIGNAL-ENGINE\Data).
set "DATA="
for /f "usebackq delims=" %%d in (`powershell -NoProfile -Command "try { (Get-Content (Join-Path $env:ProgramData 'OG-SIGNAL-ENGINE\install.json') -Raw | ConvertFrom-Json).data } catch { '' }"`) do set "DATA=%%d"
if not defined DATA set "DATA=C:\OG-SIGNAL-ENGINE\Data"
if not exist "%DATA%\Database\signals.db" ( echo Can't find the engine's data at "%DATA%". & pause & exit /b 1 )

if exist "%WORK%" rmdir /s /q "%WORK%"
mkdir "%WORK%"
echo Downloading the review tools...
for %%f in (replay.mjs replay.test.mjs intel.mjs practice.mjs practice.sql intel-extra.mjs) do (
  powershell -NoProfile -Command "Invoke-WebRequest -UseBasicParsing '%RAW%/%%f' -OutFile '%WORK%\%%f'" || ( echo Download failed: %%f & pause & exit /b 1 )
)

cd /d "%WORK%"
> "%OUT%" echo OG-BOT PR 681 Intel review (read-only), %DATE% %TIME%
>> "%OUT%" echo Data folder found: yes
>> "%OUT%" echo Node:
"%NODE%" --version >> "%OUT%"
echo Running the checks (a minute or two)...
>> "%OUT%" echo.
>> "%OUT%" echo ===== 1. replay self-test =====
"%NODE%" replay.test.mjs >> "%OUT%" 2>&1
>> "%OUT%" echo.
>> "%OUT%" echo ===== 2. intel report (closed trades, cutoff %CUTOFF%) =====
"%NODE%" intel.mjs "%DATA%" %CUTOFF% >> "%OUT%" 2>&1
>> "%OUT%" echo.
>> "%OUT%" echo ===== 3. practice paper watchlist (%CUTOFF% to %UNTIL%) =====
"%NODE%" practice.mjs "%DATA%" %CUTOFF% %UNTIL% >> "%OUT%" 2>&1
>> "%OUT%" echo.
>> "%OUT%" echo ===== 4. engine status, practice diagnostics, big losses =====
"%NODE%" intel-extra.mjs "%DATA%" "%STATUS%" %CUTOFF% %UNTIL% >> "%OUT%" 2>&1

cd /d "%USERPROFILE%"
rmdir /s /q "%WORK%"
echo.
echo Done. The result is on your Desktop: OG-REVIEW-681.txt
echo Paste its contents into the Claude chat.
start "" notepad "%OUT%"
pause
