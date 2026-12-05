# OG B0T → MT5 copier (Python, free, no MetaApi)

Copies the OG Trade Bot's signals into your own Vantage MT5 account. It runs
on a Windows PC (or a Windows VPS) next to the MetaTrader 5 terminal, using
the free `MetaTrader5` Python package. The Python package only works on
Windows, with the MT5 terminal open and logged in.

What it does, every 3 seconds:

| The bot | The copier |
| --- | --- |
| a signal fills (entry reached) | opens a market order, `lot` lots |
| TP1 banked on a runner | closes half |
| price reaches the bot's stop (original, profit lock or trailing) | closes the rest at market |
| the signal is over (stopped, TP, time-up, called off) | closes the rest at market |

Every trade goes to the broker with its stop loss and take profit, so it's
protected even if the PC goes off. Once a trade is more than $10 in profit,
the broker stop moves to lock half the best profit so far ($5 of $10) and
trails it up from there, never back. (`use_broker_stop` in config.ini is no
longer used.)

## Setup

1. **MT5.** Install MetaTrader 5 from Vantage's site. Log in to your Vantage
   account (start with a **demo** account). In the toolbar, turn on
   **Algo Trading** (it goes green). In Market Watch, right-click → Show All,
   and note the exact names for gold and bitcoin (e.g. `XAUUSD`, `BTCUSD`;
   some accounts add a suffix like `XAUUSD+`).
2. **Python.** Install Python 3.12 (64-bit) from python.org. Tick
   **"Add python.exe to PATH"** on the first screen.
3. **The copier.** Put this folder (`og_copier.py`, `requirements.txt`,
   `config.example.ini`) on the PC, e.g. `C:\og-copier`. Open Command Prompt
   there and run:
   ```
   pip install -r requirements.txt
   copy config.example.ini config.ini
   notepad config.ini
   ```
4. **The token.** In Lovable → Cloud → Database → `site_content`, open the
   row with key `copy.feedToken` and copy its value into `token =` in
   `config.ini`. Fix `symbol_XAUUSD` / `symbol_BTCUSD` if your names differ.
   Keep `dry_run = true` for now. Save.
5. **Dry run.** Double-click `start_copier.bat` (or run `py -3.14 og_copier.py`). It should say "Connected to …" and,
   when the bot posts and a signal fills, print "(dry run) would open …".
6. **Live (demo first).** Set `dry_run = false`, run it again, and watch a
   few trades copy on the demo. (Dry runs remember their pretend trades in
   `copier_state_dry.json`, separate from live, so nothing carries over.) Then log MT5 in to the real account (same
   PC) and run it.
7. **Keep it running.** Leave the window open; Windows sleep off
   (Settings → System → Power → Never). If it stops, start it again: it
   remembers its trades in `copier_state.json` and carries on.
   For 24/7, use a Windows VPS (ask Vantage whether they give one free
   for funded accounts; otherwise any cheap Windows VPS).

## Settings (`config.ini`)

- `lot`: `bot` (default): exactly the lot the Copy Trader B0T shows for
  each signal (0.05 to 0.3, bigger when it's surer); a signal it takes no
  lot on isn't copied. Or a number (e.g.
  `0.02`) for a fixed lot; at 0.01 it can't split at TP1. Nothing about
  your account is sent to the bot: anyone with the token just runs the
  copier and copies.
- Every lot (except the Boss's manual trades) is capped so the trade's stop
  loses at most 2% of the MT5 balance, 1% in high-frequency mode (many
  trades run at once). Never under 0.01. The window says when it caps one.
- `max_late_minutes`: don't jump into a signal that filled longer ago.
- `max_open`: most copied trades open at once.
- `markets`: `XAUUSD,BTCUSD`, or just one.
- Symbol names: if your broker adds a suffix (e.g. `XAUUSD+`, `XAUUSD.r`),
  the copier finds it by itself; `symbol_XAUUSD` / `symbol_BTCUSD` only need
  setting when there's more than one match.

## Remote settings

Every copier also follows settings saved on the server (site_content
`copy.settings`, JSON), read on every check, so they can be changed without
touching the laptop. Anything set there wins over `config.ini`; anything not
set keeps `config.ini`. Keys:

- `paused`: `true` stops new trades (open ones are still managed and closed).
- `lot`: `"bot"` or a fixed lot (0.01 to 5).
- `markets`: e.g. `["XAUUSD","BTCUSD"]`. A market switched off takes no new
  trades; its open trades are still managed. Symbol names stay in
  `config.ini` (`symbol_XAUUSD`, `symbol_BTCUSD`).
- `maxOpen`, `maxLateMinutes`, `useBrokerStop`.

The Boss can change them from Telegram too: in a private chat with the Copy
Trader B0T, `/settings` shows them and `/pause`, `/resume`, `/lot bot` or
`/lot 0.05`, `/markets gold btc`, `/maxopen 6`, `/late 10` and
`/brokerstop on|off` change them.

The token and `dry_run` stay on the laptop only. The copier logs
"Remote settings: …" each time they change.

## On a USB stick, for other people

See `STICK.md`: a small app (`og_stick.py` → `OGCopier.exe`) with a sign-in
screen, a dashboard and a Start button, MT5 in portable mode on the stick,
and per-user keys the Boss manages from the Copy Trader B0T.

## Safety

- `config.ini` holds the token: don't share it. A new token in
  `site_content` (`copy.feedToken`) locks the old one out.
- It never touches trades it didn't open (magic number 196196).
- Trading is risky; nothing here is financial advice.
