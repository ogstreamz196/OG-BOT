# OG B0T: gives the website the Copy Trader B0T's and the OG Trade Bot's keys, so their chats and buttons answer.
# The Boss runs it on the Intel (ADD BOT KEYS.bat) and presses Yes. Both keys are already on this PC, in the signal
# engine's settings; they are copied to C:\OG-SITE\site.env, which only administrators can read. They are never shown,
# logged or sent anywhere. It turns nothing on: signals, copying and trading stay as they are.
param([string]$File = 'C:\OG-SITE\site.env', [string]$Engine = 'C:\OG-SIGNAL-ENGINE\config.json', [string]$Task = 'OG B0T site')
$ErrorActionPreference = 'Stop'
$Names = 'TELEGRAM_CREDENTIAL_KEY', 'SIGNALS_BOT_TOKEN'

function Set-EnvLine([string[]]$Lines, [string]$Name, [string]$Value) {
  $done = $false
  $out = foreach ($l in $Lines) {
    if ($l -match "^\s*$([regex]::Escape($Name))\s*=") { if (-not $done) { $done = $true; "$Name=$Value" } } else { $l }
  }
  if (-not $done) { $out = @($out) + "$Name=$Value" }
  return , @($out)
}

# The site's lines with both keys in. Stops before anything is written if the engine hasn't got one of them.
function Add-BotKeys([string[]]$Lines, $From) {
  foreach ($n in $Names) {
    $v = "$($From.$n)".Trim()
    if (-not $v -or $v -match '[\r\n]') { throw "The signal engine hasn't got $n. Nothing was changed." }
    $Lines = Set-EnvLine $Lines $n $v
  }
  return , @($Lines)
}
if ($env:OG_TEST -eq '1') { return }

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  return
}
try {
  foreach ($f in $File, $Engine) { if (-not (Test-Path $f)) { throw "Can't find $f. Is this the Intel?" } }
  Write-Host "`nCopy Trader B0T and OG Trade Bot: keys for the website" -ForegroundColor Cyan
  $old = [IO.File]::ReadAllLines($File)
  $lines = Add-BotKeys $old ((Get-Content $Engine -Raw | ConvertFrom-Json).env)
  # A copy of the settings as they were, with the same lock: only administrators can read it.
  $backup = "$File.before-bot-keys"
  if (-not (Test-Path $backup)) {
    New-Item -ItemType File $backup | Out-Null
    Set-Acl $backup (Get-Acl $File)
    [IO.File]::WriteAllLines($backup, $old, (New-Object Text.UTF8Encoding $false))
  }
  # Written in place, so the file keeps its lock.
  [IO.File]::WriteAllText($File, (($lines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding $false))
  Stop-ScheduledTask -TaskName $Task
  Start-Sleep -Seconds 2
  Start-ScheduledTask -TaskName $Task
  Write-Host "`nDone. The website is starting again and both bots can answer in about a minute." -ForegroundColor Green
} catch {
  Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Press Enter to close'
