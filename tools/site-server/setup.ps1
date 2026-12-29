# OG B0T SITE SERVER setup (the Boss, 2026-12-25). Run by INSTALL-OG-SITE.bat as administrator. Safe to run again:
# it keeps site.env, the installed versions and the tunnel. Puts ogbot.co.uk's server on this PC:
#   C:\OG-SITE\site-server.mjs   keeps the site running and updated (tools/site-server in the OG-BOT repo)
#   C:\OG-SITE\site.env          the site's secrets: typed in here once, never anywhere else
#   Cloudflare Tunnel            carries visitors to it (Windows service "Cloudflared"); nothing opened on the router
$ErrorActionPreference = "Stop"
$Dir = 'C:\OG-SITE'
$Task = 'OG B0T site'
$Src = $PSScriptRoot  # tools/site-server in a copy of the repo (the repo is private: nothing is downloaded without a key)
$Port = 8787

function Say($t, $c = 'Gray') { Write-Host $t -ForegroundColor $c }
function Step($n, $t) { Say ''; Say ("  [" + $n + "/6] " + $t) 'Cyan' }
function Fail($t) { Say ''; Say ('  ' + $t) 'Red'; Read-Host '  Press Enter to close' | Out-Null; exit 1 }

Say ''
Say '  ===============================================' 'White'
Say '     OG B0T SITE SERVER: the website on this PC' 'White'
Say '  ===============================================' 'White'

Step 1 'Node.js'
$node = 'C:\Program Files\nodejs\node.exe'
function Node-Ok {
  if (-not (Test-Path $node)) { return $false }
  $v = ((& $node -v) -replace '^v', '').Split('.')
  return ([int]$v[0] -gt 22) -or ([int]$v[0] -eq 22 -and [int]$v[1] -ge 13)
}
if (Node-Ok) { Say ('     Node.js ' + (& $node -v) + ' is ready.') 'Green' }
else {
  Say '     Installing the latest Node.js LTS (a minute or two)...'
  try { winget install -e --id OpenJS.NodeJS.LTS --scope machine --silent --accept-source-agreements --accept-package-agreements | Out-Null } catch {}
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

Step 2 'The site server'
foreach ($f in 'site-server.mjs', 'RUN.bat', 'site.env.example') {
  if (-not (Test-Path (Join-Path $Src $f))) { Fail ($f + ' is missing next to setup.ps1. Run this from a full copy of the repo.') }
}
if (Get-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue) { Stop-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'site-server\.mjs|OG-SITE\\versions' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
Copy-Item (Join-Path $Src 'site-server.mjs') (Join-Path $Dir 'site-server.mjs') -Force
Copy-Item (Join-Path $Src 'RUN.bat') (Join-Path $Dir 'RUN.bat') -Force
Say '     Copied.' 'Green'

Step 3 'The site''s secrets (site.env)'
$envFile = Join-Path $Dir 'site.env'
if (-not (Test-Path $envFile)) {
  Copy-Item (Join-Path $Src 'site.env.example') $envFile
  Say '     Notepad opens now. Paste each value after its = (copy them from Lovable and the hub), save, close Notepad.' 'Yellow'
  Say '     Leave a line empty if you don''t have it: that feature quietly waits until you add it.' 'Yellow'
  Start-Process notepad.exe $envFile -Wait
} else { Say '     Kept your site.env (edit C:\OG-SITE\site.env any time, then restart the PC or run this again).' 'Green' }
# The key that lets this PC download updates while the repo is private. Typed in here once, hidden; Enter skips it.
$lines = @(Get-Content $envFile -Encoding UTF8)
if (-not ($lines -match '^\s*GITHUB_UPDATE_KEY\s*=\s*\S')) {
  Say '     Paste the read-only GitHub update key for OG-BOT (it stays hidden). Without it a private repo sends no updates.' 'Yellow'
  $sec = Read-Host '     Key' -AsSecureString
  $key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  if ($key) {
    $keep = @($lines | Where-Object { $_ -notmatch '^\s*GITHUB_UPDATE_KEY\s*=' }) + ('GITHUB_UPDATE_KEY=' + $key.Trim())
    [IO.File]::WriteAllLines($envFile, [string[]]$keep, (New-Object Text.UTF8Encoding $false))
    Say '     Saved.' 'Green'
  } else { Say '     Skipped: run this again when you have it.' 'Yellow' }
  $key = $null
}
# Only administrators and the system can read it.
icacls $envFile /inheritance:r /grant:r '*S-1-5-18:(F)' '*S-1-5-32-544:(F)' | Out-Null

Step 4 'Cloudflare Tunnel'
$cf = @('C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $cf) {
  try { winget install -e --id Cloudflare.cloudflared --silent --accept-source-agreements --accept-package-agreements | Out-Null } catch {}
  $cf = @('C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe') | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $cf) { Fail 'cloudflared did not install. Install it from developers.cloudflare.com (Downloads), then run this again.' }
if (Get-Service -Name 'Cloudflared' -ErrorAction SilentlyContinue) {
  Say '     The tunnel is already installed.' 'Green'
} else {
  Say '     Paste the tunnel token from Cloudflare (Zero Trust > Networks > Tunnels > og-bot-intel). It stays hidden.' 'Yellow'
  $sec = Read-Host '     Token' -AsSecureString
  $tok = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  if (-not $tok) { Fail 'No token: run this again when you have it.' }
  & $cf service install $tok | Out-Null
  $tok = $null
  if (-not (Get-Service -Name 'Cloudflared' -ErrorAction SilentlyContinue)) { Fail 'The tunnel did not install. Check the token and run this again.' }
  Say '     Tunnel installed: it starts with Windows.' 'Green'
}

Step 5 'Start with Windows, stay awake'
$run = Join-Path $Dir 'RUN.bat'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/c "' + $run + '"') -WorkingDirectory $Dir
$trigger = New-ScheduledTaskTrigger -AtStartup
$who = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $Task -Action $action -Trigger $trigger -Principal $who -Settings $set -Force | Out-Null
powercfg /change standby-timeout-ac 0 | Out-Null
powercfg /change hibernate-timeout-ac 0 | Out-Null
Start-ScheduledTask -TaskName $Task
Say '     Running, and starts by itself whenever this PC boots.' 'Green'

Step 6 'Check'
Say '     Waiting for the first build to download and start (up to 3 minutes)...'
$ok = $false
for ($i = 0; $i -lt 36 -and -not $ok; $i++) {
  Start-Sleep -Seconds 5
  try { $ok = (Invoke-WebRequest ('http://127.0.0.1:' + $Port + '/welcome') -UseBasicParsing -TimeoutSec 10).StatusCode -eq 200 } catch {}
}
if ($ok) { Say '     The site answers on this PC. Open https://beta.ogbot.co.uk on your phone.' 'Green' }
else { Say '     Not answering yet: it may still be downloading. Look in C:\OG-SITE\logs\site-server.log.' 'Yellow' }

Say ''
Say '  ===============================================' 'White'
Say '     Done. It updates itself after every change:' 'White'
Say '     no need to run this again.' 'White'
Say '  ===============================================' 'White'
Read-Host '  Press Enter to close' | Out-Null
