# OG B0T: lets the Intel's copy of the site read and save songs on the Boss's own Google Drive.
# First, once, at console.cloud.google.com: switch on "Google Drive API" and "Google Sheets API", then Credentials >
# Create credentials > OAuth client ID > Desktop app, and download the file. The Boss runs this (ADD GOOGLE DRIVE.bat),
# signs in on Google's own page and presses Allow. The three values go only to C:\OG-SITE\site.env, which only
# administrators can read. They are never shown or logged.
param([string]$File = 'C:\OG-SITE\site.env', [string]$Task = 'OG B0T site')
$ErrorActionPreference = 'Stop'

# Set-EnvLine, shared with the Telegram helper (with OG_TEST on, that file only defines it).
$was = $env:OG_TEST; $env:OG_TEST = '1'
try { . "$PSScriptRoot\add-telegram.ps1" -File $File -Task $Task } finally { $env:OG_TEST = $was }

# The newest Google key file: { "installed": { client_id, client_secret, ... } }
function Find-Client([string]$Folder) {
  foreach ($f in Get-ChildItem $Folder -Filter 'client_secret*.json' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending) {
    try { $c = ([IO.File]::ReadAllText($f.FullName) | ConvertFrom-Json).installed } catch { continue }
    if ($c.client_id -match '\.apps\.googleusercontent\.com$' -and $c.client_secret) { return @{ Path = $f.FullName; Id = $c.client_id; Secret = $c.client_secret } }
  }
}
function New-Code { $b = New-Object byte[] 48; $r = [Security.Cryptography.RandomNumberGenerator]::Create(); $r.GetBytes($b); ConvertTo-Url64 $b }
function ConvertTo-Url64([byte[]]$b) { [Convert]::ToBase64String($b).TrimEnd('=').Replace('+', '-').Replace('/', '_') }
function Get-Challenge([string]$Code) { ConvertTo-Url64 ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::ASCII.GetBytes($Code))) }
if ($env:OG_TEST -eq '1') { return }

$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Start-Process powershell.exe -Verb RunAs -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
  return
}
$web = $null
try {
  if (-not (Test-Path $File)) { throw "Can't find $File. Is the OG B0T site installed on this PC?" }
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Write-Host "`nOG B0T's songs on your Google Drive" -ForegroundColor Cyan
  $client = Find-Client (Join-Path $env:USERPROFILE 'Downloads')
  if (-not $client) { throw "No Google key file in Downloads. At Google Cloud: Credentials > Create credentials > OAuth client ID > Desktop app > Download JSON. Then run this again." }

  # Google sends the answer back to this PC only, on a free port.
  $t = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback), 0
  $t.Start(); $port = $t.LocalEndpoint.Port; $t.Stop()
  $back = "http://127.0.0.1:$port/"
  $web = New-Object Net.HttpListener
  $web.Prefixes.Add($back); $web.Start()
  $code = New-Code; $state = New-Code
  $ask = [ordered]@{
    client_id = $client.Id; redirect_uri = $back; response_type = 'code'; access_type = 'offline'; prompt = 'consent'; state = $state
    scope = 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets'
    code_challenge = (Get-Challenge $code); code_challenge_method = 'S256'
  }
  $q = ($ask.GetEnumerator() | ForEach-Object { "$($_.Key)=$([Uri]::EscapeDataString($_.Value))" }) -join '&'
  Write-Host "Your browser opens now. Pick the Google account that holds the songs, tick both boxes and press Continue."
  Start-Process "https://accounts.google.com/o/oauth2/v2/auth?$q"

  $end = (Get-Date).AddMinutes(10); $got = $null
  while (-not $got) {
    $wait = $web.BeginGetContext($null, $null)
    while (-not $wait.AsyncWaitHandle.WaitOne(500)) { if ((Get-Date) -gt $end) { throw 'Nobody pressed Allow within 10 minutes. Run this again.' } }
    $c = $web.EndGetContext($wait)
    $a = $c.Request.QueryString
    $mine = $a['state'] -ceq $state
    $say = [Text.Encoding]::UTF8.GetBytes($(if ($mine) { 'Done here. Go back to the OG B0T window.' } else { 'Not this one.' }))
    $c.Response.ContentType = 'text/plain'; $c.Response.OutputStream.Write($say, 0, $say.Length); $c.Response.Close()
    if ($mine) { if ($a['code']) { $got = $a['code'] } else { throw 'Google said no. Nothing was changed.' } }
  }
  # Answers from Google can hold the keys, so an error is never printed as it came.
  try {
    $r = Invoke-RestMethod 'https://oauth2.googleapis.com/token' -Method Post -TimeoutSec 30 -Body @{
      client_id = $client.Id; client_secret = $client.Secret; code = $got; code_verifier = $code; grant_type = 'authorization_code'; redirect_uri = $back
    }
  } catch { throw "Google didn't accept the key file. Download it again and retry." }
  if (-not $r.refresh_token) { throw 'Google gave no lasting key. Run this again.' }
  if ($r.scope -notmatch 'auth/drive(\s|$)') { throw 'The Google Drive box was not ticked. Run this again and tick both boxes.' }
  try { $who = (Invoke-RestMethod 'https://www.googleapis.com/drive/v3/about?fields=user' -Headers @{ Authorization = "Bearer $($r.access_token)" } -TimeoutSec 30).user.emailAddress }
  catch { throw 'Signed in, but Drive is not switched on in Google Cloud. Switch on "Google Drive API" there, wait a minute, then run this again.' }
  if ((Read-Host "This is $who. Does it hold OG B0T's songs? (y/n)") -notmatch '^\s*y') { throw 'Nothing was changed.' }

  $lines = [IO.File]::ReadAllLines($File)
  $lines = Set-EnvLine $lines 'GOOGLE_OAUTH_CLIENT_ID' $client.Id
  $lines = Set-EnvLine $lines 'GOOGLE_OAUTH_CLIENT_SECRET' $client.Secret
  $lines = Set-EnvLine $lines 'GOOGLE_OAUTH_REFRESH_TOKEN' $r.refresh_token
  # Written in place, so the file keeps its lock: only administrators can read it.
  [IO.File]::WriteAllText($File, (($lines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding $false))
  Stop-ScheduledTask -TaskName $Task
  Start-Sleep -Seconds 2
  Start-ScheduledTask -TaskName $Task
  Write-Host "`nDone. Songs play in about a minute." -ForegroundColor Green
  if ((Read-Host 'Delete the key file from Downloads? It is not needed any more (y/n)') -match '^\s*y') { Remove-Item -LiteralPath $client.Path }
} catch {
  Write-Host "`n$($_.Exception.Message)" -ForegroundColor Red
} finally {
  if ($web) { $web.Close() }
}
Read-Host 'Press Enter to close'
