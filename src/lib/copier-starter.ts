// The OG SIGNAL BOT's one-click starter for Windows (the Boss, 2026-12-04: "make a clear terminal script to
// run with no further steps from user apart from to press start stop in telegram copy bot"). Pure text,
// shared by the ready zip on /copier and the single-file download (/api/public/copier-files).
//
// Double-click it once. It:
//   1. installs Python 3.12 (64-bit) for this user if it isn't there (winget, else python.org's installer),
//   2. installs the copier's packages,
//   3. adds itself to Windows start-up (so it runs again after a restart),
//   4. runs the copier, and starts it again if it ever stops (straight away when it stopped to update itself:
//      exit code 3, og_copier.py's self-update, the Boss, 2026-12-06).
// Trading is started and stopped from the Copy Trader B0T in Telegram (the copier follows that switch).

export const STARTER_NAME = "START OG SIGNAL BOT.bat";
export const ZIP_FOLDER = "OG SIGNAL BOT";
export const ZIP_NAME = "OG-SIGNAL-BOT.zip";

const PY_VERSION = "3.12.8";

/** The starter batch file (Windows wants CRLF). Pure. */
export function starterBat(): string {
  return [
    "@echo off",
    "setlocal",
    "title OG SIGNAL BOT",
    'cd /d "%~dp0"',
    "echo ============================================================",
    "echo   OG SIGNAL BOT",
    "echo   Keep this window open (minimise it). MetaTrader 5 must be",
    "echo   open, logged in, with Algo Trading switched on.",
    "echo   Start and stop trading from the Copy Trader B0T in Telegram.",
    "echo ============================================================",
    "echo.",
    "",
    "rem 1. Python 3.12 (64-bit), installed once for this user.",
    "call :findpy",
    "if not defined PY (",
    "  echo Installing Python ^(one time, a few minutes^)...",
    "  winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements >nul 2>nul",
    "  call :findpy",
    ")",
    "if not defined PY (",
    "  echo Downloading Python from python.org...",
    `  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest https://www.python.org/ftp/python/${PY_VERSION}/python-${PY_VERSION}-amd64.exe -OutFile $env:TEMP\\og-python.exe"`,
    '  "%TEMP%\\og-python.exe" /quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1',
    "  call :findpy",
    ")",
    "if not defined PY (",
    "  echo Python couldn't be installed. Install Python 3.12 from python.org, then run this again.",
    "  pause",
    "  exit /b 1",
    ")",
    "",
    "rem 2. The copier's packages.",
    "echo Getting ready...",
    "%PY% -m pip install --quiet --disable-pip-version-check --upgrade -r requirements.txt",
    "",
    "rem 3. Start with Windows from now on (a shortcut in the start-up folder).",
    'set "LINK=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\OG SIGNAL BOT.lnk"',
    "if not exist \"%LINK%\" powershell -NoProfile -ExecutionPolicy Bypass -Command \"$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LINK); $s.TargetPath='%~f0'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Save()\" >nul 2>nul",
    "",
    "rem 4. Run, and start again if it ever stops.",
    ":run",
    "echo Running. Use the Copy Trader B0T in Telegram to start or stop trading.",
    "%PY% og_copier.py",
    "if %errorlevel%==3 (",
    "  echo Updated to the newest version. Starting it now...",
    "  goto run",
    ")",
    "echo.",
    "echo The copier stopped. Starting again in 15 seconds (close this window to stop it).",
    "timeout /t 15 /nobreak >nul",
    "goto run",
    "",
    ":findpy",
    'set "PY="',
    'py -3.12 --version >nul 2>nul && set "PY=py -3.12"',
    'if not defined PY if exist "%LOCALAPPDATA%\\Programs\\Python\\Python312\\python.exe" set PY="%LOCALAPPDATA%\\Programs\\Python\\Python312\\python.exe"',
    'if not defined PY py -3 --version >nul 2>nul && set "PY=py -3"',
    "exit /b 0",
    "",
  ].join("\r\n");
}

/** The read-me in the zip. Pure. */
export function readMe(): string {
  return [
    "OG SIGNAL BOT",
    "=============",
    "",
    "One time:",
    "  1. Open MetaTrader 5, log in to your account and switch on Algo Trading.",
    `  2. Double-click "${STARTER_NAME}".`,
    "     It installs what it needs by itself and starts again with Windows.",
    "",
    "After that:",
    "  Start and stop trading from the Copy Trader B0T in Telegram. Nothing else to do.",
    "  Keep MetaTrader 5 open. To stop the program itself, close its window.",
    "",
    "config.ini holds your private token: don't share this folder.",
    "Trading is risky; nothing here is financial advice.",
    "",
  ].join("\r\n");
}

/** The read-me in the universal zip (no token inside: the bot connects from the dashboard). Pure. */
export function universalReadMe(): string {
  return [
    "OG SIGNAL BOT",
    "=============",
    "Copies every OG B0T signal into your own MetaTrader 5 (MT5) account",
    "and manages each trade (stop loss, take profits, trailing) by itself.",
    "",
    "BEFORE YOU START",
    "  - A Windows PC or Windows VPS.",
    "  - MetaTrader 5 installed and logged in to your account (try a demo account first).",
    "  - OG SIGNAL BOT access on your ogbot.co.uk account: claim it free (while it's free)",
    "    or buy days in the Store, on ogbot.co.uk/store or signals.ogbot.co.uk/store.",
    "",
    "SET IT UP (one time, about 2 minutes)",
    "  1. Unzip this folder somewhere you'll keep it, e.g. Documents",
    "     (right-click the zip > Extract All). Don't run it from inside the zip.",
    "  2. Open MetaTrader 5 and press Algo Trading in the toolbar so it turns green.",
    `  3. Double-click "${STARTER_NAME}".`,
    "     The first time, it installs Python and what it needs (a few minutes).",
    '     If Windows says "Windows protected your PC", press More info > Run anyway.',
    "  4. A black window shows a code like ABCD-EFGH and opens your OG Signals dashboard.",
    "     Sign in, check the PC name and MT5 account shown are yours, and press",
    "     Connect this PC. If the page doesn't open, go to signals.ogbot.co.uk,",
    "     open Bot and type the code in.",
    '  5. The window says "Connected" and starts copying. Done.',
    "     The bot is now tied to this PC and this MT5 account.",
    "",
    "EVERY DAY",
    "  - Leave MetaTrader 5 and the black window open. It starts again with Windows.",
    '  - Copy on/off: the Bot page on OG Signals ("Open OG Signals" in this folder),',
    "    or the Copy Trader B0T in Telegram (lot size, pairs, manual trades).",
    "  - Renew your days on the Bot page or in the Store before they run out.",
    "  - Keep it running while trades are open: it closes them at their levels.",
    "    To stop the program itself, close the black window.",
    "  - It updates itself: every 30 minutes it checks ogbot.co.uk and installs any",
    "    new version by itself (open trades stay open). You never need to download",
    "    it again: just keep your days topped up.",
    "",
    "IF SOMETHING'S WRONG",
    '  - "Turn on Algo Trading": press Algo Trading in MT5 so it\'s green, then start again.',
    '  - "not logged in": log MT5 in to your account, then start again.',
    "  - A new code appears again: your access was renewed elsewhere or stopped.",
    "    Press Connect on your dashboard again.",
    '  - "Symbol not found": open config.ini and set symbol_XAUUSD / symbol_BTCUSD to',
    "    the names in your MT5 Market Watch.",
    "  - Moving to a new PC or MT5 account: message the Boss to free your key, then",
    "    start the bot there and press Connect.",
    "",
    "link.json (made when you connect) is this PC's access: don't share it.",
    "Trading is risky and you can lose money. Nothing here is financial advice.",
    "",
  ].join("\r\n");
}
