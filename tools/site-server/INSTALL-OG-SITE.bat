@echo off
title OG B0T SITE SERVER setup
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
rem The repo is private: setup uses the files next to this one, so run it from a copy of the repo.
set "SETUP=%~dp0setup.ps1"
if not exist "%SETUP%" (
  echo setup.ps1 is missing. Run this from the tools\site-server folder of a copy of the OG-BOT repo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%SETUP%"
