# OG B0T: gives the Intel's copy of the site OG B0T's Telegram token, so the Intel can send the Boss's messages.
# The Boss runs it (ADD TELEGRAM TOKEN.bat), presses Yes and pastes the token. It is hidden while typed, checked with Telegram,
# and written only to C:\OG-SITE\site.env, which only administrators can read. It is never shown or logged.
# It changes nothing at Telegram: messages members send still go where they went before.
param([string]$File = 'C:\OG-SITE\site.env', [string]$Task = 'OG B0T site')
$ErrorActionPreference = 'Stop'

function Set-EnvLine([string[]]$Lines, [string]$Name, [string]$Value) {
  $done = $false
  $out = foreach ($l in $Lines) {
    if ($l -match "^\s*$([regex]::Escape($Name))\s*=") { if (-not $done) { $done = $true; "$Name=$Value" } } else { $l }
  }
  if (-not $done) { $out = @($out) + "$Name=$Value" }
  return , @($out)
}
if ($env:OG_TEST -eq '1') { return }

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  return
}
try {
  if (-not (Test-Path $File)) { throw "Can't find $File. Is the OG B0T site installed on this PC?" }
  Write-Host "`nOG B0T's Telegram token" -ForegroundColor Cyan
  Write-Host "In Telegram: open @BotFather, send /mybots, press OG B0T, press API Token, copy it."
  Write-Host "Don't press 'Revoke': that would stop the bot everywhere.`n"
  $name = $null
  while (-not $name) {
    $s = Read-Host 'Paste it here (it stays hidden), then press Enter' -AsSecureString
    $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
    try { $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
    if ($token -notmatch '^\d{6,12}:[\w-]{30,60}$') { Write-Host "That isn't a whole bot token. Try again." -ForegroundColor Yellow; continue }
    # The address holds the token, so an error is never printed as it came.
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    try { $name = (Invoke-RestMethod "https://api.telegram.org/bot$token/getMe" -TimeoutSec 20).result.username }
    catch { Write-Host "Telegram didn't accept it, or can't be reached. Try again." -ForegroundColor Yellow }
  }
  if ((Read-Host "This is @$name. Is that OG B0T? (y/n)") -notmatch '^\s*y') { throw 'Nothing was changed.' }
  $lines = Set-EnvLine ([IO.File]::ReadAllLines($File)) 'OG_BOT_TOKEN' $token
  # Written in place, so the file keeps its lock: only administrators can read it.
  [IO.File]::WriteAllText($File, (($lines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding $false))
  Set-Clipboard -Value ' '
  Stop-ScheduledTask -TaskName $Task
  Start-Sleep -Seconds 2
  Start-ScheduledTask -TaskName $Task
  Write-Host "`nDone. The Intel can send as @$name in about a minute. The token was cleared from the clipboard." -ForegroundColor Green
} catch {
  Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Press Enter to close'
