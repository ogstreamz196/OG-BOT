@echo off
rem CoDUB Claude setup for the Intel PC (OG SIGNAL ENGINE). Double-click it, then say Yes to the admin question.
rem It puts Git and Claude Code on this PC and saves your Claude and GitHub tokens in C:\ProgramData\CoDUB (admins only).
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s = Get-Content -Raw -LiteralPath '%~f0'; $i = $s.IndexOf('#PS' + 'START'); Invoke-Expression $s.Substring($i)"
exit /b
#PSSTART
# CoDUB Claude setup (OG SIGNAL ENGINE). Run once, as administrator, from the desktop icon.
$ErrorActionPreference = "Stop"
Write-Host "CoDUB Claude setup: Claude on this PC will build CoDUB ideas you send from Telegram." -ForegroundColor Cyan
if (-not (Test-Path "C:\Program Files\Git\cmd\git.exe")) {
  Write-Host "1/4 Installing Git..."
  winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements
} else { Write-Host "1/4 Git is already here." }
$claude = Get-ChildItem "C:\Users\*\.local\bin\claude.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $claude) {
  Write-Host "2/4 Installing Claude Code..."
  Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
  $claude = Get-ChildItem "C:\Users\*\.local\bin\claude.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
} else { Write-Host "2/4 Claude Code is already here." }
if (-not $claude) { Write-Host "Claude Code didn't install. Close this, restart the PC and try again." -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }
Write-Host ""
Write-Host "3/4 Claude sign-in. A browser opens: sign in with your Claude account, then come back here." -ForegroundColor Cyan
Write-Host "    When it shows a long token starting sk-ant-oat, copy it."
& $claude.FullName setup-token
$ct = Read-Host "Paste the Claude token here"
Write-Host ""
Write-Host "4/4 GitHub. A browser opens on GitHub's new-token page." -ForegroundColor Cyan
Write-Host "    Name: Intel CoDUB. Expiration: 1 year. Repository access: Only select repositories -> CoDUB-Launchpad."
Write-Host "    Permissions -> Repository: Contents = Read and write, Pull requests = Read and write. Then Generate token and copy it."
Start-Process "https://github.com/settings/personal-access-tokens/new"
$gt = Read-Host "Paste the GitHub token here"
New-Item -ItemType Directory -Force -Path "C:\ProgramData\CoDUB" | Out-Null
$file = "C:\ProgramData\CoDUB\codub-worker.json"
@{ claude_token = $ct.Trim(); github_token = $gt.Trim(); claude_path = $claude.FullName } | ConvertTo-Json | Set-Content -Path $file -Encoding UTF8
icacls $file /inheritance:r /grant:r "*S-1-5-32-544:F" "*S-1-5-18:F" | Out-Null
Write-Host ""
Write-Host "Done! Within a minute Telegram's /intel will say the Intel is ready for Claude." -ForegroundColor Green
Read-Host "Press Enter to close"
