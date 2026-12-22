// The files the Boss's PC gets for the OG SIGNAL ENGINE (signal-engine.ts). No secrets in here: the PC gets its
// settings only by pairing, after the Boss approves its code on ogbot.co.uk.

import { WINDOWS_DATA_FOLDERS } from "./signal-engine-layout";

/** Where the installer suggests the program goes (the Boss can choose another folder). */
export const ENGINE_DIR = "C:\\OG-SIGNAL-ENGINE";

/** bootstrap.mjs: pairs the PC once (--pair), then keeps engine.mjs up to date and runs it. */
export const BOOTSTRAP_JS = `// OG SIGNAL ENGINE starter. Pairs this PC with OG B0T once, then runs the engine and keeps it up to date.
import { existsSync, readFileSync, writeFileSync, renameSync, copyFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { hostname } from "node:os";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const SITE = "https://ogbot.co.uk";
const CONFIG = path.join(DIR, "config.json");
const ENGINE = path.join(DIR, "engine.mjs");
const api = async (body, key) => {
  const r = await fetch(SITE + "/api/public/signal-engine", {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "x-og-engine-key": key } : {}) },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error("OG B0T answered " + r.status);
  return r;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Tell OG B0T how an update went (2026-12-20: the PC sat on one version for a week and nothing said why).
// Short, no secrets: versions, a note and the last lines of this starter's own log. Never stops the start.
const report = async (key, note, extra = {}) => {
  try {
    let log = "";
    try {
      const OUTP = path.join(DIR, "Logs", "starter.log");
      if (existsSync(OUTP)) log = readFileSync(OUTP, "utf8").slice(-1500);
    } catch {}
    await fetch(SITE + "/api/public/signal-engine", {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { "x-og-engine-key": key } : {}) },
      body: JSON.stringify({ action: "engine-report", host: hostname(), note, log, ...extra }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {}
};

async function pair() {
  const { code, poll } = await (await api({ action: "link-start", host: hostname() })).json();
  // Ready to paste on ogbot.co.uk.
  let copied = false;
  try { copied = process.platform === "win32" && spawnSync("clip", { input: code }).status === 0; } catch {}
  console.log("");
  console.log("  Your pairing code:   " + code);
  console.log("");
  console.log("  On ogbot.co.uk open Boss > Signals control room > PC engine,");
  console.log("  " + (copied ? "paste this code (it is already copied)" : "type this code") + " and tap Approve. Waiting...");
  for (let i = 0; i < 180; i++) {
    await sleep(5000);
    const j = await (await api({ action: "link-poll", code, poll })).json();
    if (j.status === "ok") {
      writeFileSync(CONFIG, JSON.stringify({ engineKey: j.engineKey, env: j.env, site: SITE }));
      console.log("  Paired. The engine will now run on this PC.");
      return;
    }
    if (j.status === "expired") throw new Error("The code expired. Run the installer again.");
  }
  throw new Error("Not approved in time. Run the installer again.");
}

async function update(key) {
  const r = await api({ action: "bundle" }, key);
  const version = r.headers.get("x-og-engine-version") || "dev";
  writeFileSync(ENGINE + ".new", await r.text());
  renameSync(ENGINE + ".new", ENGINE);
  writeFileSync(path.join(DIR, "version.txt"), version);
  return version;
}

if (process.argv.includes("--pair")) {
  await pair();
  await sleep(200);
  process.exit(0);
}
if (!existsSync(CONFIG)) {
  console.error("Not paired yet: run the installer.");
  process.exit(1);
}
const { engineKey } = JSON.parse(readFileSync(CONFIG, "utf8"));
// --check: does OG B0T still take this PC's key? 0 yes, 2 refused, 3 couldn't ask.
if (process.argv.includes("--check")) {
  const code = await api({ action: "version" }, engineKey).then(
    () => 0,
    (e) => (String(e.message).endsWith(" 401") ? 2 : 3),
  );
  await sleep(200); // Windows: let the connection close before leaving, or the exit code can be lost.
  process.exit(code);
}
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8").trim() : "");
const VER = path.join(DIR, "version.txt");
const PREV = path.join(DIR, "engine.prev.mjs");
const PREV_VER = path.join(DIR, "version.prev.txt");
// A version that crashed straight away is skipped until a newer one is published.
const BAD = path.join(DIR, "bad-version.txt");
const OUT = path.join(DIR, "Logs", "starter.log");
try {
  if (existsSync(OUT) && statSync(OUT).size > 5000000) renameSync(OUT, OUT + ".old");
} catch {}
let version = read(VER);
try {
  const want = (await (await api({ action: "version" }, engineKey)).json()).version;
  const bad = read(BAD);
  if (want && (!existsSync(ENGINE) || (want !== version && want !== bad))) {
    if (existsSync(ENGINE) && version) {
      copyFileSync(ENGINE, PREV);
      writeFileSync(PREV_VER, version);
    }
    const was = version;
    version = await update(engineKey);
    await report(engineKey, "updating", { from: was, to: version, bad });
  } else await report(engineKey, want === bad ? "skipping a version that crashed here" : "up to date", { version, want, bad });
} catch (e) {
  console.error("Update check failed (" + e.message + "), running what's here.");
  await report(engineKey, "update check failed: " + e.message, { version });
  if (!existsSync(ENGINE)) process.exit(1);
}
const started = Date.now();
const child = spawn(process.execPath, [ENGINE], {
  cwd: DIR,
  stdio: "inherit",
  env: { ...process.env, OG_ENGINE_DIR: DIR, OG_ENGINE_VERSION: version },
});
child.on("exit", async (code) => {
  // A new version that stops within 2 minutes (not an update restart): go back to the last good one.
  const prev = read(PREV_VER);
  if (code !== 75 && Date.now() - started < 120000 && existsSync(PREV) && prev && prev !== version) {
    console.error("Version " + version + " stopped straight away: going back to " + prev);
    writeFileSync(BAD, version);
    copyFileSync(PREV, ENGINE);
    writeFileSync(VER, prev);
    await report(engineKey, "rolled back: version " + version + " stopped straight away (code " + code + ")", { version, prev });
  }
  process.exit(code ?? 1);
});
`;

/** RUN.bat: started by Windows at boot; never changes. It works from whatever folder it's in. Each start it
 * fetches the latest starter (so the starter updates itself too), then runs it; it restarts the engine if it
 * ever stops and after every update. */
export const RUN_BAT = `@echo off
cd /d "%~dp0"
if not exist Logs mkdir Logs
:loop
curl -fsSL -o bootstrap.new "https://ogbot.co.uk/api/public/signal-engine?file=bootstrap" && move /y bootstrap.new bootstrap.mjs >nul
"%ProgramFiles%\\nodejs\\node.exe" bootstrap.mjs >> Logs\\starter.log 2>&1
timeout /t 10 /nobreak >nul
goto loop
`;

const PS_FOLDERS = WINDOWS_DATA_FOLDERS.map((f) => `'${f}'`).join(", ");

/** setup.ps1: the guided setup, downloaded fresh by the installer each time it runs (so it's always the latest).
 * Asks where the program and the data go, installs or updates Node.js, makes the data folders, pairs the PC
 * and sets the engine to start with Windows. Running it again updates the install and can move it. */
export const SETUP_PS1 = `# OG SIGNAL ENGINE setup. Run by INSTALL-OG-SIGNAL-ENGINE.bat.
$ErrorActionPreference = 'Stop'
$Api = 'https://ogbot.co.uk/api/public/signal-engine'
$Task = 'OG SIGNAL ENGINE'
$Folders = @(${PS_FOLDERS})
$Host.UI.RawUI.WindowTitle = 'OG SIGNAL ENGINE setup'
Add-Type -AssemblyName System.Windows.Forms

function Say($t, $c = 'Gray') { Write-Host $t -ForegroundColor $c }
function Step($n, $t) { Say ''; Say ('  ' + $n + '. ' + $t) 'White' }
function Fail($t) { Say ''; Say ('  ' + $t) 'Red'; Read-Host '  Press Enter to close' | Out-Null; exit 1 }

$me = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not ([Security.Principal.WindowsPrincipal]$me).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Fail 'Run INSTALL-OG-SIGNAL-ENGINE.bat again and say Yes when Windows asks.'
}

function Pick-Folder($title, $start) {
  $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = $title
  $d.ShowNewFolderButton = $true
  if ($start -and (Test-Path $start)) { $d.SelectedPath = $start }
  $r = $d.ShowDialog($owner)
  $owner.Dispose()
  if ($r -eq 'OK') { return $d.SelectedPath }
  return $null
}
function Inside-PC($p) {
  $root = [IO.Path]::GetPathRoot($p)
  if (-not $root -or $root.StartsWith('\\\\')) { return $false }
  $disk = Get-CimInstance Win32_LogicalDisk -Filter ("DeviceID='" + $root.Substring(0, 2) + "'")
  return ($disk -and $disk.DriveType -eq 3)
}
function Show-Drives {
  Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
    $label = ''
    if ($_.VolumeName) { $label = '  (' + $_.VolumeName + ')' }
    Say ('       ' + $_.DeviceID + '  ' + [math]::Round($_.FreeSpace / 1GB) + ' GB free of ' + [math]::Round($_.Size / 1GB) + ' GB' + $label)
  }
}
function With-Name($p, $name) {
  if ((Split-Path $p -Leaf) -eq $name) { return $p }
  return (Join-Path $p $name)
}
function Ask-Place($question, $explain, $default, $name) {
  Say ('     ' + $explain)
  Say ('     [1] ' + $default + '   (recommended)') 'Green'
  Say  '     [2] Choose another folder or drive...'
  while ($true) {
    $k = Read-Host '     Type 1 or 2, then Enter'
    if ($k -eq '' -or $k -eq '1') { return $default }
    if ($k -eq '2') {
      $p = Pick-Folder $question (Split-Path $default)
      if (-not $p) { Say '     Nothing chosen.' 'Yellow'; continue }
      if (-not (Inside-PC $p)) { Say '     Choose a drive inside this PC (not a network drive): the engine starts before anyone signs in.' 'Yellow'; continue }
      $p = With-Name $p $name
      Say ('     Using ' + $p) 'Green'
      return $p
    }
  }
}

Say ''
Say '  ===============================================' 'White'
Say '     OG SIGNAL ENGINE  -  the signals run on this PC' 'White'
Say '  ===============================================' 'White'

# An earlier install: its places are the defaults, and it's stopped while files change.
$marker = Join-Path $env:ProgramData 'OG-SIGNAL-ENGINE\\install.json'
$old = $null
if (Test-Path $marker) { $old = Get-Content $marker -Raw | ConvertFrom-Json }
if (-not $old -and (Test-Path '${ENGINE_DIR}\\config.json')) {
  $old = [pscustomobject]@{ program = '${ENGINE_DIR}'; data = '' }
}
if ($old) { Say ('  Found the engine in ' + $old.program + ': this updates it.') 'Green' }

Step 1 'Where should the program go?'
$progDefault = '${ENGINE_DIR}'
if ($old) { $progDefault = $old.program }
$prog = Ask-Place 'Choose where OG SIGNAL ENGINE goes' 'The engine, its settings and this PC''s key (small, locked to administrators).' $progDefault 'OG-SIGNAL-ENGINE'

Step 2 'Where should the data and backups go?'
Say '     Drives in this PC:'
Show-Drives
$dataDefault = Join-Path (Split-Path $prog) 'OG-SIGNAL-DATA'
if ($old -and $old.data) { $dataDefault = $old.data }
$data = Ask-Place 'Choose where the signal data and backups go' 'The learning database, the copy of the cloud, daily / weekly / nightly backups, exports and logs. It grows over time, so a big drive is best.' $dataDefault 'OG-SIGNAL-DATA'

Step 3 'Node.js (runs the engine)'
$node = Join-Path $env:ProgramFiles 'nodejs\\node.exe'
function Node-Ok {
  if (-not (Test-Path $node)) { return $false }
  $v = (& $node -p 'process.versions.node').Trim().Split('.')
  return ([int]$v[0] -gt 22) -or ([int]$v[0] -eq 22 -and [int]$v[1] -ge 13)
}
if (Node-Ok) { Say ('     Node.js ' + (& $node -v) + ' is ready.') 'Green' }
else {
  Say '     Installing the latest Node.js LTS (a minute or two)...'
  try { winget install -e --id OpenJS.NodeJS.LTS --scope machine --silent --accept-source-agreements --accept-package-agreements | Out-Null } catch {}
  if (-not (Node-Ok)) { try { winget upgrade -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements | Out-Null } catch {} }
  if (-not (Node-Ok)) {
    $arch = 'x64'
    if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { $arch = 'arm64' }
    $rel = (Invoke-RestMethod 'https://nodejs.org/dist/index.json' | Where-Object { $_.lts } | Select-Object -First 1).version
    $msi = Join-Path $env:TEMP ('node-' + $rel + '-' + $arch + '.msi')
    Invoke-WebRequest ('https://nodejs.org/dist/' + $rel + '/node-' + $rel + '-' + $arch + '.msi') -OutFile $msi -UseBasicParsing
    Start-Process msiexec.exe -Wait -ArgumentList ('/i "' + $msi + '" /qn /norestart')
  }
  if (-not (Node-Ok)) { Fail 'Node.js did not install. Install the LTS version from nodejs.org, then run this again.' }
  Say ('     Node.js ' + (& $node -v) + ' installed.') 'Green'
}

Step 4 'Folders'
if (Get-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'bootstrap\\.mjs|engine\\.mjs' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Force -Path $prog | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $prog 'Logs') | Out-Null
foreach ($f in $Folders) { New-Item -ItemType Directory -Force -Path (Join-Path $data $f) | Out-Null }
# Moving: copy everything across (the old folder is left as it is: nothing is ever deleted).
if ($old -and $old.program -ne $prog -and (Test-Path $old.program)) {
  robocopy $old.program $prog /E /XD Data /R:1 /W:1 /NFL /NDL /NJH /NJS | Out-Null
  Say ('     Copied the program from ' + $old.program) 'Green'
}
if ($old -and $old.data -and $old.data -ne $data -and (Test-Path $old.data)) {
  robocopy $old.data $data /E /R:1 /W:1 /NFL /NDL /NJH /NJS | Out-Null
  Say ('     Copied the data from ' + $old.data + ' (the old copy is still there)') 'Green'
}
# The program folder holds this PC's key: administrators only. The Boss can read the data folder; only the
# engine and administrators change it, and Exports is his to use.
# (SYSTEM and Administrators by their fixed ids, so it works in any Windows language.)
icacls $prog /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
icacls $data /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' ($me.Name + ':(OI)(CI)RX') | Out-Null
icacls (Join-Path $data 'Exports') /grant ($me.Name + ':(OI)(CI)M') | Out-Null
$readme = @(
  'OG SIGNAL ENGINE data folder',
  '',
  'Database\\signals.db         The learning data (shadow trades). The live file: never delete it.',
  'Cloud-Copy\\cloud.db         A live copy of the cloud''s signal tables, refreshed every 5 minutes.',
  'Backups\\Daily               signals.db once a day (newest 14 kept).',
  'Backups\\Weekly              signals.db once a week (newest 12 kept).',
  'Backups\\Cloud-Nightly       Every cloud table each night, one .jsonl.gz per table (newest 14 nights kept).',
  'Exports                     CSV files saved from OG B0T Control.',
  'Logs                        What the engine has been doing.',
  '',
  'Open OG B0T Control from the desktop icon to browse all of it.'
)
[IO.File]::WriteAllLines((Join-Path $data 'README.txt'), $readme)
Say ('     Program: ' + $prog) 'Green'
Say ('     Data:    ' + $data) 'Green'

Step 5 'Engine files'
Invoke-WebRequest ($Api + '?file=bootstrap') -OutFile (Join-Path $prog 'bootstrap.mjs') -UseBasicParsing
Invoke-WebRequest ($Api + '?file=run') -OutFile (Join-Path $prog 'RUN.bat') -UseBasicParsing
[IO.File]::WriteAllText((Join-Path $prog 'settings.json'), (@{ dataDir = $data } | ConvertTo-Json))
New-Item -ItemType Directory -Force -Path (Split-Path $marker) | Out-Null
[IO.File]::WriteAllText($marker, (@{ program = $prog; data = $data } | ConvertTo-Json))
Say '     Up to date.' 'Green'

Step 6 'Pair this PC with OG B0T'
# A key OG B0T no longer takes counts as not paired (2026-12-22).
$paired = Test-Path (Join-Path $prog 'config.json')
if ($paired) {
  & $node (Join-Path $prog 'bootstrap.mjs') --check
  if ($LASTEXITCODE -eq 2) { $paired = $false; Say '     This PC needs a new key.' 'Yellow' }
}
if ($paired) { Say '     Already paired.' 'Green' }
else {
  Push-Location $prog
  & $node 'bootstrap.mjs' --pair
  $ok = $LASTEXITCODE -eq 0
  Pop-Location
  if (-not $ok) { Fail 'Pairing did not finish. Run the installer again to get a new code.' }
}

Step 7 'Start with Windows, stay awake'
$run = Join-Path $prog 'RUN.bat'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $run + '"') -WorkingDirectory $prog
$trigger = New-ScheduledTaskTrigger -AtStartup
$who = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $Task -Action $action -Trigger $trigger -Principal $who -Settings $set -Force | Out-Null
# On 24/7: no sleep or hibernate when plugged in, and fast startup off so Wake-on-LAN works after a shut down.
powercfg /change standby-timeout-ac 0 | Out-Null
powercfg /change hibernate-timeout-ac 0 | Out-Null
reg add 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power' /v HiberbootEnabled /t REG_DWORD /d 0 /f | Out-Null
Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' } | ForEach-Object {
  try { Set-NetAdapterPowerManagement -Name $_.Name -WakeOnMagicPacket Enabled -ErrorAction Stop } catch {}
}
Start-ScheduledTask -TaskName $Task
Say '     The engine is running and starts by itself whenever this PC boots.' 'Green'

Say ''
Say '  ===============================================' 'White'
Say '     Done. Open "OG B0T Control" on the desktop in a minute.' 'White'
Say '     Everything updates itself from now on: no need to run this again.' 'White'
Say '  ===============================================' 'White'
Start-Process explorer.exe $data
Read-Host '  Press Enter to close' | Out-Null
`;

/** INSTALL-OG-SIGNAL-ENGINE.bat: double-click once (it asks Windows for administrator rights itself). It
 * downloads the latest guided setup (setup.ps1) and runs it. */
export const INSTALL_BAT = `@echo off
title OG SIGNAL ENGINE setup
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
set "SETUP=%TEMP%\\og-signal-engine-setup.ps1"
curl -fsSL -o "%SETUP%" "https://ogbot.co.uk/api/public/signal-engine?file=setup"
if errorlevel 1 (
  echo Couldn't reach ogbot.co.uk. Check the internet connection and run this again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%SETUP%"
`;

/**
 * RECONNECT-OG-SIGNAL-ENGINE.bat: a new key for a PC whose key is refused (the Boss, 2026-12-22). Nothing else on the
 * PC changes: the program, data and settings stay where they are, and the engine keeps running until the Boss has
 * approved the code. Then the engine restarts, which fetches the latest version.
 */
export const RECONNECT_BAT = INSTALL_BAT.replace("OG SIGNAL ENGINE setup", "Reconnect OG SIGNAL ENGINE")
  .replace("og-signal-engine-setup.ps1", "og-signal-engine-reconnect.ps1")
  .replace("file=setup", "file=reconnect-setup");

export const RECONNECT_PS1 = `# Reconnects the OG SIGNAL ENGINE on this PC to OG B0T. Run by RECONNECT-OG-SIGNAL-ENGINE.bat.
$ErrorActionPreference = 'Stop'
$Api = 'https://ogbot.co.uk/api/public/signal-engine'
$Task = 'OG SIGNAL ENGINE'
function Say($t, $c = 'Gray') { Write-Host $t -ForegroundColor $c }
function Fail($t) { Say ''; Say ('  ' + $t) 'Red'; Read-Host '  Press Enter to close' | Out-Null; exit 1 }
trap { Fail ('It stopped: ' + $_.Exception.Message + ' Nothing was removed. Run this file again.') }

Say ''
Say '  RECONNECT THE OG SIGNAL ENGINE' 'White'
$prog = '${ENGINE_DIR}'
$marker = Join-Path $env:ProgramData 'OG-SIGNAL-ENGINE\\install.json'
if (Test-Path $marker) { $prog = (Get-Content $marker -Raw | ConvertFrom-Json).program }
$node = Join-Path $env:ProgramFiles 'nodejs\\node.exe'
$boot = Join-Path $prog 'bootstrap.mjs'
if (-not (Test-Path (Join-Path $prog 'RUN.bat')) -or -not (Test-Path $node) -or -not (Get-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue)) {
  Fail ('The signal engine is not on this PC (' + $env:COMPUTERNAME + '). Run this file on the Intel PC.')
}
Invoke-WebRequest ($Api + '?file=bootstrap') -OutFile $boot -UseBasicParsing

$check = 2
if (Test-Path (Join-Path $prog 'config.json')) {
  & $node $boot --check
  $check = $LASTEXITCODE
}
if ($check -eq 3) { Fail 'Could not reach ogbot.co.uk. Check the internet connection and run this again.' }
if ($check -eq 0) { Say '  This PC is already connected. Restarting the engine to update it.' 'Green' }
else {
  & $node $boot --pair
  if ($LASTEXITCODE -ne 0) { Fail 'Not approved in time. Run this file again to get a new code.' }
  & $node $boot --check
  if ($LASTEXITCODE -ne 0) { Fail 'ogbot.co.uk did not confirm the new key. Run this file again.' }
}

Say '  Restarting the engine...'
Stop-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'bootstrap\\.mjs|engine\\.mjs' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 2
Start-ScheduledTask -TaskName $Task

Say ''
Say '  Done. The engine is connected and updates itself from now on.' 'Green'
Read-Host '  Press Enter to close' | Out-Null
`;

/**
 * The graphics-card PC's one-time setup (the Boss, 2026-12-13, gpu-seat.ts): run on the Boss's GPD Pocket 4 with the
 * RTX 5080 dock. Installs Ollama if missing, lets it answer on the home network only (OLLAMA_HOST 0.0.0.0, firewall
 * open to the local subnet only, models kept loaded 30 minutes), and downloads GPU_MODEL. Ollama then starts with
 * Windows by itself, so the PC joins the AI desk whenever it's switched on. No secrets, nothing else changed.
 */
export const POCKET_BAT = `@echo off
title OG B0T AI helper setup
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
set "SETUP=%TEMP%\\og-ai-helper-setup.ps1"
curl -fsSL -o "%SETUP%" "https://ogbot.co.uk/api/public/signal-engine?file=pocket-setup"
if errorlevel 1 (
  echo Couldn't reach ogbot.co.uk. Check the internet connection and run this again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%SETUP%"
`;

export const POCKET_PS1 = `$ErrorActionPreference = "Stop"
$model = "qwen2.5:14b"
Write-Host ""
Write-Host "OG B0T AI helper setup" -ForegroundColor Yellow
Write-Host "This PC will help the AI desk whenever it's switched on and on the same home network as the OG SIGNAL ENGINE PC."
Write-Host ""
try {
  $exe = Join-Path $env:LOCALAPPDATA "Programs\\Ollama\\ollama.exe"
  if (-not (Test-Path $exe)) {
    Write-Host "1/4 Installing Ollama (free, from its official source)..."
    winget install -e --id Ollama.Ollama --accept-package-agreements --accept-source-agreements --silent | Out-Host
    if (-not (Test-Path $exe)) { throw "Ollama didn't install. Install it from ollama.com, then run this again." }
  } else { Write-Host "1/4 Ollama is already installed." }

  Write-Host "2/4 Letting it answer on your home network only..."
  [Environment]::SetEnvironmentVariable("OLLAMA_HOST", "0.0.0.0:11434", "User")
  [Environment]::SetEnvironmentVariable("OLLAMA_KEEP_ALIVE", "30m", "User")
  $env:OLLAMA_HOST = "0.0.0.0:11434"
  $env:OLLAMA_KEEP_ALIVE = "30m"
  Get-NetFirewallRule -DisplayName "OG B0T AI helper" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  # The home network and the Boss's own Tailscale network (100.64.0.0/10) only: never the open internet.
  New-NetFirewallRule -DisplayName "OG B0T AI helper" -Direction Inbound -Protocol TCP -LocalPort 11434 -RemoteAddress LocalSubnet,100.64.0.0/10 -Action Allow -Profile Any | Out-Null

  Write-Host "3/4 Restarting Ollama with the new settings..."
  Get-Process "ollama app","ollama" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
  $app = Join-Path $env:LOCALAPPDATA "Programs\\Ollama\\ollama app.exe"
  if (Test-Path $app) { Start-Process $app } else { Start-Process $exe -ArgumentList "serve" -WindowStyle Hidden }
  Start-Sleep -Seconds 5

  Write-Host "Tailscale (so it can help from any network)..."
  $ts = "C:\\Program Files\\Tailscale\\tailscale.exe"
  if (-not (Test-Path $ts)) {
    winget install -e --id Tailscale.Tailscale --accept-package-agreements --accept-source-agreements --silent | Out-Host
  }
  if (Test-Path $ts) {
    & $ts up --unattended 2>$null | Out-Host
    Write-Host "If a Tailscale sign-in page opened, sign in with the same account you use on the engine PC."
  } else { Write-Host "Tailscale didn't install; it will still help on the home network." -ForegroundColor Yellow }

  Write-Host "Telling the website when this laptop is online (once a minute, from any network)..."
  $hdir = Join-Path $env:LOCALAPPDATA "OG-AI-Helper"
  New-Item -ItemType Directory -Force -Path $hdir | Out-Null
  $tok = Join-Path $hdir "token.txt"
  if (-not (Test-Path $tok)) {
    -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ }) | Set-Content -Path $tok -NoNewline
  }
  $beat = Join-Path $hdir "beat.ps1"
  @'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$token = (Get-Content (Join-Path $dir "token.txt") -Raw).Trim()
while ($true) {
  try {
    $gpu = $null
    $smi = "C:\\Windows\\System32\\nvidia-smi.exe"
    if (Test-Path $smi) { $gpu = (& $smi --query-gpu=name --format=csv,noheader 2>$null | Select-Object -First 1) }
    $ai = $false
    try { Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 3 | Out-Null; $ai = $true } catch {}
    $ts = $false
    $tse = "C:\\Program Files\\Tailscale\\tailscale.exe"
    if (Test-Path $tse) { & $tse status *> $null; $ts = ($LASTEXITCODE -eq 0) }
    $body = @{ action = "helper-beat"; token = $token; host = $env:COMPUTERNAME; gpu = $gpu; ai = $ai; tailscale = $ts } | ConvertTo-Json -Compress
    Invoke-RestMethod -Method Post -Uri "https://ogbot.co.uk/api/public/signal-engine" -ContentType "application/json" -Body $body -TimeoutSec 15 | Out-Null
  } catch {}
  Start-Sleep -Seconds 60
}
'@ | Set-Content -Path $beat
  # Its own step: if Windows won't take the task, the rest of the setup still finishes.
  try {
    # The full account name (with the PC's or the account's domain in front): the short name alone is refused.
    $me = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $act = New-ScheduledTaskAction -Execute "conhost.exe" -Argument ('--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + $beat + '"')
    $trg = New-ScheduledTaskTrigger -AtLogOn -User $me
    $who = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
    $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
    Register-ScheduledTask -TaskName "OG B0T laptop online" -Action $act -Trigger $trg -Principal $who -Settings $set -Force | Out-Null
    Start-ScheduledTask -TaskName "OG B0T laptop online"
  } catch {
    Write-Host ("The online check couldn't be set up: " + $_.Exception.Message) -ForegroundColor Yellow
    Write-Host "Everything else still works; the AI desk can still use this PC."
  }

  Write-Host "4/4 Downloading the AI model ($model, about 9 GB, once)..."
  & $exe pull $model
  if ($LASTEXITCODE -ne 0) { throw "The model download didn't finish. Run this again to carry on." }

  Write-Host ""
  Write-Host "Done." -ForegroundColor Green
  Write-Host "Whenever it's switched on (on Tailscale, or on the engine PC's home network), the engine finds it within about 2 minutes and gives it AI desk work."
  Write-Host "Check it on the website: Signals control room, PC engine, 'Graphics-card PC'."
} catch {
  Write-Host ""
  Write-Host ("Setup stopped: " + $_.Exception.Message) -ForegroundColor Red
}
Write-Host ""
Read-Host "Press Enter to close"
`;
