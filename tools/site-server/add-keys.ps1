# OG B0T: puts the Boss's own service keys on the Intel's copy of the site, one paste each (ADD OTHER KEYS.bat).
# Enter skips one and leaves it as it was. They are hidden while pasted, checked for the right shape, and written only
# to C:\OG-SITE\site.env, which only administrators can read. They are never shown, logged or sent anywhere by this.
param([string]$File = 'C:\OG-SITE\site.env', [string]$Task = 'OG B0T site')
$ErrorActionPreference = 'Stop'

# Set-EnvLine, shared with the Telegram helper (with OG_TEST on, that file only defines it).
$was = $env:OG_TEST; $env:OG_TEST = '1'
try { . "$PSScriptRoot\add-telegram.ps1" -File $File -Task $Task } finally { $env:OG_TEST = $was }

$Keys = @(
  @{ Name = 'STRIPE_SECRET_KEY'; Shape = '^(sk|rk)_live_\w{20,}$'; Say = "Stripe secret key: dashboard.stripe.com > Developers > API keys. Starts with sk_live_ or rk_live_" }
  @{ Name = 'STRIPE_WEBHOOK_SECRET'; Shape = '^whsec_\S{20,}$'; Say = "Stripe signing secret: Developers > Webhooks > the one ending ogbot.co.uk/api/public/payments/webhook > Signing secret. Starts with whsec_" }
  @{ Name = 'SUNO_API_KEY'; Shape = '^[\w-]{20,}$'; Say = 'Suno key: sunoapi.org > API keys' }
)
if ($env:OG_TEST -eq '1') { return }

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  return
}
try {
  if (-not (Test-Path $File)) { throw "Can't find $File. Is the OG B0T site installed on this PC?" }
  Write-Host "`nOG B0T's other keys. Press Enter to skip one." -ForegroundColor Cyan
  $lines = [IO.File]::ReadAllLines($File); $added = @()
  foreach ($k in $Keys) {
    Write-Host "`n$($k.Say)"
    while ($true) {
      $s = Read-Host 'Paste it here (it stays hidden), then press Enter' -AsSecureString
      $p = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
      try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }
      if (-not $v) { Write-Host 'Skipped.'; break }
      if ($v -cnotmatch $k.Shape) { Write-Host "That doesn't look like this key. Try again, or press Enter to skip." -ForegroundColor Yellow; continue }
      $lines = Set-EnvLine $lines $k.Name $v; $added += $k.Name; Write-Host 'Got it.' -ForegroundColor Green; break
    }
  }
  Set-Clipboard -Value ' '
  if (-not $added) { throw 'Nothing was changed.' }
  # Written in place, so the file keeps its lock: only administrators can read it.
  [IO.File]::WriteAllText($File, (($lines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding $false))
  Stop-ScheduledTask -TaskName $Task
  Start-Sleep -Seconds 2
  Start-ScheduledTask -TaskName $Task
  Write-Host "`nDone: $($added -join ', '). They work in about a minute, and the clipboard was cleared." -ForegroundColor Green
} catch {
  Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
}
Read-Host 'Press Enter to close'
