@echo off
title OG B0T SITE SERVER setup
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
set "SETUP=%TEMP%\og-site-setup.ps1"
curl -fsSL -o "%SETUP%" "https://raw.githubusercontent.com/ogstreamz196/OG-BOT/lovable-sync/tools/site-server/setup.ps1"
if errorlevel 1 (
  echo Couldn't reach GitHub. Check the internet connection and run this again.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%SETUP%"
