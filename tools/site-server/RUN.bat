@echo off
rem OG B0T SITE SERVER: started by the scheduled task "OG B0T site" when the PC boots.
cd /d "%~dp0"
if not exist logs mkdir logs
"C:\Program Files\nodejs\node.exe" site-server.mjs >> logs\runner.log 2>&1
