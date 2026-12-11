"""
OG B0T -> MT5 copier (free, no MetaApi).

Runs on a Windows PC (or Windows VPS) next to the MetaTrader 5 terminal,
logged in to your Vantage account. Every few seconds it reads the OG Trade
Bot's signals from ogbot.co.uk (/api/public/copy-feed) and copies them:

  * a signal fills            -> open a market order (LOT lots)
  * TP1 banked on a runner    -> close half
  * the signal is over        -> close the rest at market
  * price hits the bot's stop -> close at market straight away

Every trade goes to the broker with its stop loss and take profit (the Boss,
2026-12-05), so it's protected even if the PC goes off. Once a trade is more
than $10 in profit the broker stop locks half the best profit so far and
trails it up, never back.

Settings live in config.ini next to this file (see config.example.ini).

It keeps itself up to date (the Boss, 2026-12-06): every 30 minutes it asks
ogbot.co.uk for the current version, and when there's a new one it checks the
download, installs any new packages, swaps the file and restarts through the
starter. Set auto_update = false in config.ini to stop that.

Nothing to set up by hand (the Boss, 2026-12-06: "users dont need any input"):
on Windows it installs MetaTrader 5 from Vantage when there's none, opens it
with Algo Trading switched on, and puts an OG Signals shortcut on the desktop.
"""

import configparser
import hashlib
import math
import io
import json
import os
import subprocess
import sys
import tempfile
import time
import uuid
import platform
import shutil
import webbrowser
from datetime import datetime, timedelta, timezone

import MetaTrader5 as mt5
import requests

# Where config.ini, the trade memory and the status file live: next to this
# file, or the folder the stick's app (og_stick.py) names.
HERE = os.environ.get("OG_COPIER_HOME") or os.path.dirname(os.path.abspath(__file__))
MAGIC = 196196
# One id per start of the copier, so the server can tell a second copy of the
# same key from this one.
INSTANCE = uuid.uuid4().hex


def stick_id():
    """The drive this copier lives on: the disk's hardware serial when Windows
    gives one, else the volume's serial. A user's key locks to it on first use."""
    drive = os.path.splitdrive(HERE)[0].rstrip(":")
    if os.name != "nt" or not drive:
        return "no-drive"
    try:
        out = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                f"(Get-Partition -DriveLetter {drive} | Get-Disk).SerialNumber",
            ],
            capture_output=True,
            text=True,
            timeout=15,
        ).stdout.strip()
        serial = "".join(ch for ch in out if ch.isalnum())
        if len(serial) >= 4:
            return f"disk-{serial}"[:80]
    except Exception:
        pass
    try:
        import ctypes

        vol = ctypes.c_ulong(0)
        ok = ctypes.windll.kernel32.GetVolumeInformationW(
            f"{drive}:\\", None, 0, ctypes.byref(vol), None, None, None, 0
        )
        if ok:
            return f"vol-{vol.value:08X}"
    except Exception:
        pass
    return "no-drive"


STICK = stick_id()
ACCESS_NOTE = None

# ── settings ────────────────────────────────────────────────────────────────
cfg = configparser.ConfigParser()
if not cfg.read(os.path.join(HERE, "config.ini")):
    sys.exit("config.ini not found: copy config.example.ini to config.ini and fill it in.")
c = cfg["copier"]
FEED_URL = c.get("feed_url", "https://ogbot.co.uk/api/public/copy-feed")
TOKEN = c.get("token", "").strip()
# The universal zip has no token: the bot connects itself from the member's
# dashboard and keeps its access in link.json (see link_from_dashboard).
LINK_FILE = os.path.join(HERE, "link.json")
LINK_URL = FEED_URL.replace("copy-feed", "copier-link")
CONNECT_URL = FEED_URL.replace("copy-feed", "copier-connect")
FROM_LINK = False
if len(TOKEN) < 24:
    try:
        with open(LINK_FILE, encoding="utf-8") as f:
            TOKEN = str(json.load(f).get("token", "")).strip()
            FROM_LINK = True
    except (OSError, ValueError, AttributeError):
        TOKEN = ""
# "bot": the same lot the bot's test account takes on each signal; a number:
# that lot on every trade.
LOT_SETTING = c.get("lot", "bot").strip().lower()
LOT = 0.02 if LOT_SETTING == "bot" else float(LOT_SETTING)
# Lot-size bands (set remotely): the copier takes a lot inside the band, bigger
# the surer the signal. The band replaces the old lot + multiplier controls.
LOT_BANDS = {"small": (0.01, 0.05), "medium": (0.05, 0.15), "large": (0.1, 0.5)}
LOT_BAND = "small"

DRY_RUN = c.getboolean("dry_run", True)
# Every trade carries its stop loss and take profit at the broker (the Boss, 2026-12-05: "stop loss and take profit at
# the broker on every Windows bot trade"), whatever config.ini or the card says.
USE_BROKER_STOP = True
# Profit lock (the Boss, 2026-12-05: "move sl into profit when profit hits above 10usd automatically then start
# trailing"): once a trade is more than LOCK_FROM_USD in profit, the broker stop locks LOCK_SHARE of the best profit
# seen so far ($5 of $10) and follows it up, never back.
LOCK_FROM_USD = 10.0
LOCK_SHARE = 0.5
# Hold time from the card (copy settings holdMin, 0 = off): a trade still open after this many minutes is closed at
# market, but only when it isn't losing (the Boss, 2026-12-11) — a trade in the red keeps running on its stop.
HOLD_MIN = 0
POLL_SECONDS = c.getfloat("poll_seconds", 3)
MAX_LATE_MINUTES = c.getfloat("max_late_minutes", 10)
MAX_OPEN = c.getint("max_open", 6)
# The max-open the settings ask for, before high-frequency mode lifts it.
BASE_MAX_OPEN = MAX_OPEN
MARKETS = [m.strip().upper() for m in c.get("markets", "XAUUSD,BTCUSD").split(",") if m.strip()]
# Symbol names for every market the bot trades (your broker's names), so a
# market switched on remotely is ready, and one switched off is still managed.
KNOWN_MARKETS = sorted(set(MARKETS) | {"XAUUSD", "BTCUSD"})
SYMBOLS = {m: c.get(f"symbol_{m}", m) for m in KNOWN_MARKETS}
PAUSED = False
# High-frequency mode (set remotely): bigger lots, quicker checks, more open.
HFT = False
MAX_MULTIPLIER = 4.0
REMOTE = {}
MT5_PATH = c.get("mt5_path", "").strip() or None
# A path that isn't absolute is from this folder, so a USB stick works whatever
# drive letter the PC gives it.
if MT5_PATH and not os.path.isabs(MT5_PATH):
    MT5_PATH = os.path.join(HERE, MT5_PATH)
# Portable MT5 (keeps its login and data in its own folder, e.g. on the stick).
MT5_PORTABLE = c.getboolean("mt5_portable", False)
STATUS_FILE = os.path.join(HERE, "copier_status.json")
# The latest error and MT5 login, sent with each check-in (the member's Bot page shows them).
LAST_ERROR = None
# The member's Results page: this copier's closed trades go to the server about once a minute.
CLOSED_EVERY = 60
LAST_CLOSED_AT = 0.0
LAST_LOGIN = ""
ACCESS = None

# Dry runs keep their own memory, so pretend trades never reach a live run.
STATE_FILE = os.path.join(HERE, "copier_state_dry.json" if DRY_RUN else "copier_state.json")

# Self-update (the Boss, 2026-12-06: "users only worry about keeping the token active"). Only when this file
# runs as the program (not inside the stick's app or a built .exe).
AUTO_UPDATE = c.getboolean("auto_update", True)
UPDATE_EVERY = 30 * 60
UPDATE_EXIT = 3  # tells the starter to start the new version straight away
FILES_URL = FEED_URL.replace("copy-feed", "copier-files")
SELF = os.path.abspath(__file__)
STARTER = os.path.join(HERE, "START OG SIGNAL BOT.bat")
CHECKED_FILE = os.path.join(HERE, "update_checked.txt")
CAN_UPDATE = AUTO_UPDATE and __name__ == "__main__" and not getattr(sys, "frozen", False)

# ── remote files (the Boss, 2026-12-06: "remote desktop access to files and folders ... pull and push files
# between their mobile device and computer", and "file explorer should work on all drives"). Off unless the
# member switches it on from their own dashboard; the dashboard sends commands down the same feed and this
# bot runs them on the member's own PC (every drive). It only ever lists, reads and writes files and never
# executes anything. File bytes move through short-lived signed links the dashboard hands over.
RFS_URL = FEED_URL.replace("copy-feed", "copier-rfs")
RFS_MAX_BYTES = 50 * 1024 * 1024



def log(msg):
    stamp = datetime.now().strftime("%H:%M:%S")
    print(f"[{stamp}] {'(dry run) ' if DRY_RUN else ''}{msg}", flush=True)


# ── state: which signal is which MT5 position ──────────────────────────────
def load_state():
    try:
        with open(STATE_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def save_state(state):
    tmp = STATE_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    os.replace(tmp, STATE_FILE)


# ── MT5 helpers ────────────────────────────────────────────────────────────
def connect():
    kwargs = {}
    if MT5_PATH:
        kwargs["path"] = MT5_PATH
    if MT5_PORTABLE:
        kwargs["portable"] = True
    # A first-time login handed over by the stick's app for this start only
    # (never written to disk here; the MT5 terminal remembers it afterwards).
    login = os.environ.get("OG_MT5_LOGIN", "").strip()
    if login.isdigit() and os.environ.get("OG_MT5_PASSWORD") and os.environ.get("OG_MT5_SERVER"):
        kwargs["login"] = int(login)
        kwargs["password"] = os.environ["OG_MT5_PASSWORD"]
        kwargs["server"] = os.environ["OG_MT5_SERVER"].strip()
    ok = mt5.initialize(**kwargs)
    if not ok:
        sys.exit(f"Can't reach MetaTrader 5: {mt5.last_error()}. Is the terminal open and logged in?")
    info = mt5.account_info()
    if info is None:
        sys.exit("MetaTrader 5 is open but not logged in to an account.")
    if not mt5.terminal_info().trade_allowed:
        if algo_off_fix() and mt5.initialize(**kwargs) and mt5.terminal_info() and mt5.terminal_info().trade_allowed:
            log("Algo Trading is on.")
        else:
            sys.exit("Turn on Algo Trading in MetaTrader 5 (the button in the toolbar).")
    log(f"Connected to {info.server}, account {info.login}, balance {info.balance} {info.currency}")
    for m in MARKETS:
        if not find_symbol(m):
            sys.exit(
                f"Symbol {SYMBOLS.get(m, m)} (for {m}) not found. Set symbol_{m} in config.ini to the name in Market Watch."
            )


def find_symbol(market):
    """The broker's name for a market, selected in Market Watch: the one in
    config.ini, else the closest name the broker has for it (e.g. XAUUSD+,
    XAUUSD.r, XAUUSDm), so nobody has to edit config.ini. None when there's
    no such symbol."""
    sym = SYMBOLS.get(market, market)
    if mt5.symbol_select(sym, True):
        return sym
    try:
        names = [s.name for s in (mt5.symbols_get() or []) if s.name.upper().startswith(market)]
    except Exception:
        names = []
    for name in sorted(names, key=len):
        if mt5.symbol_select(name, True):
            SYMBOLS[market] = name
            log(f"Using {name} for {market}")
            return name
    return None


def filling(sym):
    mode = mt5.symbol_info(sym).filling_mode
    if mode & 1:
        return mt5.ORDER_FILLING_FOK
    if mode & 2:
        return mt5.ORDER_FILLING_IOC
    return mt5.ORDER_FILLING_RETURN


def round_volume(sym, vol):
    info = mt5.symbol_info(sym)
    step = info.volume_step or 0.01
    # Halves round up (0.045 -> 0.05), the same as the bot's own sums, so the
    # test account in the signals group trades exactly this lot.
    vol = round(math.floor(vol / step + 0.5 + 1e-9) * step, 8)
    return max(info.volume_min, min(info.volume_max, vol))


def position(ticket):
    pos = mt5.positions_get(ticket=ticket)
    return pos[0] if pos else None


def send(request, what):
    if DRY_RUN:
        log(f"would {what}")
        return True, None
    res = mt5.order_send(request)
    if res is None or res.retcode != mt5.TRADE_RETCODE_DONE:
        log(f"FAILED to {what}: {res.retcode if res else mt5.last_error()} {res.comment if res else ''}")
        return False, None
    log(f"{what} ok (ticket {res.order})")
    return True, res


GOLD_BIG_LOT_BALANCE = 400


def account_balance():
    """The MT5 account's balance, or None when it can't be read."""
    try:
        info = mt5.account_info()
        return float(info.balance) if info else None
    except Exception:
        return None


# The most a copied trade's stop may lose, in % of the balance: 2%, or 1% in
# high-frequency mode (many trades at once). Same as the server's COPY_RISK_PCT.
RISK_PCT = 2.0
RISK_PCT_HFT = 1.0
UNITS_PER_LOT = {"XAUUSD": 100.0, "BTCUSD": 1.0}
# The most any one trade may lose, in the account's money (the Boss, 2026-12-11: "max loss on any trade is capped at
# 30usd", then "just close manually if it hits the cap"). Trades open as usual; one down this much is closed at market.
# Same as the server's MAX_TRADE_LOSS_USD.
MAX_TRADE_LOSS = 30.0


def close_at_loss_cap():
    """Close every open trade of this bot whose loss (profit + swap) has reached MAX_TRADE_LOSS."""
    try:
        for p in mt5.positions_get() or []:
            if p.magic != MAGIC:
                continue
            if p.profit + p.swap <= -MAX_TRADE_LOSS:
                log(f"{p.symbol}: down {-(p.profit + p.swap):.2f}, closing at the {MAX_TRADE_LOSS:.0f} loss cap")
                close(p.ticket, p.symbol, p.volume, "loss cap")
    except Exception as e:
        log(f"Loss cap check failed: {e}")


def risk_cap(sig):
    """The biggest lot whose stop loses at most RISK_PCT of the balance, or None
    when the stop or balance isn't known. Never under 0.01."""
    try:
        entry = float(sig["entry"])
        stop = float(sig["stopNow"])
    except (KeyError, TypeError, ValueError):
        return None
    dist = abs(entry - stop)
    bal = account_balance()
    if dist <= 0 or not bal or bal <= 0:
        return None
    # What 1.0 lot loses at the stop, in the account's money: MT5 works it out for any symbol (crypto,
    # forex, metals), else the built-in contract sizes.
    loss = None
    try:
        sym = SYMBOLS.get(sig.get("market"), sig.get("market"))
        kind = mt5.ORDER_TYPE_BUY if sig.get("direction") == "BUY" else mt5.ORDER_TYPE_SELL
        p = mt5.order_calc_profit(kind, sym, 1.0, entry, stop)
        if p is not None and p < 0:
            loss = -float(p)
    except Exception:
        loss = None
    if loss is None:
        units = UNITS_PER_LOT.get(sig.get("market"))
        if not units:
            return None
        loss = dist * units
    pct = RISK_PCT_HFT if HFT else RISK_PCT
    return max(0.01, math.floor(bal * pct / 100 / loss * 100 + 1e-9) / 100)


def lot_for(sig):
    """The lot for this signal (band_lot), capped so its stop loses at most
    RISK_PCT of the balance (the Boss, 2026-11-17: gold stops at 0.5 lot were
    wiping the account). The Boss's manual trade is taken exactly as he set it."""
    lot = band_lot(sig)
    if sig.get("manual") and sig.get("lots"):
        return lot
    cap = risk_cap(sig)
    if cap is not None and cap < lot:
        log(f"Lot {lot} capped to {cap} so the stop risks {RISK_PCT_HFT if HFT else RISK_PCT}% at most")
        return cap
    return lot


def band_lot(sig):
    """The lot for this signal: inside the chosen band (bigger when surer), or
    the bot's own lot, or a fixed lot. A band is the lot on its own, so the old
    risk multiplier only still applies to the bot/fixed modes."""
    # The Boss's manual trade: exactly the lot he chose, whatever the mode.
    if sig.get("manual") and sig.get("lots"):
        return float(sig["lots"])
    if LOT_SETTING == "band":
        # The lot always stays inside the band set on the card.
        lo, hi = LOT_BANDS[LOT_BAND]
        if HFT:
            # High-frequency mode trades bigger: the top of the band. Bitcoin
            # always; gold only with $400 or more on the account, and the
            # bottom of the band under that (gold ties up more margin).
            if sig.get("market") != "XAUUSD":
                return hi
            bal = account_balance()
            if bal is not None:
                return hi if bal >= GOLD_BIG_LOT_BALANCE else lo
        t = 0.0
        try:
            conf = sig.get("confidence")
            if conf is not None:
                t = max(0.0, min(1.0, (float(conf) - 55) / 35))
        except (TypeError, ValueError):
            t = 0.0
        return math.floor((lo + (hi - lo) * t) * 100 + 0.5 + 1e-9) / 100
    mult = REMOTE.get("multiplier", 1) if isinstance(REMOTE, dict) else 1
    try:
        mult = float(mult or 1)
    except (TypeError, ValueError):
        mult = 1.0
    # Never more than 4x, whatever the server says (10x was dropped as too risky).
    mult = max(0.25, min(MAX_MULTIPLIER, mult))
    base = float(sig["lots"]) if LOT_SETTING == "bot" else LOT
    return base * mult


# Under this balance, in the account's own currency (USD, GBP...), the bot opens nothing new (the Boss, 2026-12-10:
# "Stop trading all bots when account balance hits under 20usd or gbp depending on native currency"). Open trades
# keep their stop loss and take profit.
BALANCE_FLOOR = 20.0
_floor_said = False


def under_floor():
    global _floor_said
    info = mt5.account_info()
    bal = float(info.balance) if info else None
    # 0 is MT5 not ready yet, not an empty account (a false alarm on 2026-12-10).
    under = bal is not None and 0 < bal < BALANCE_FLOOR
    if under and not _floor_said:
        print(f"Balance {bal:.2f} {getattr(info, 'currency', '')} is under {BALANCE_FLOOR:.0f}: no new trades until it's back.")
    if not under and _floor_said and bal is not None:
        print(f"Balance {bal:.2f} is {BALANCE_FLOOR:.0f} or more again: copying trades.")
    _floor_said = under
    return under


def open_trade(sig, sym):
    if under_floor():
        return None
    buy = sig["direction"] == "BUY"
    # A counter-trend hedge keeps its own ticket (the account is in hedging mode,
    # so a BUY and a SELL on one symbol sit side by side); the H mark makes it
    # easy to spot in MT5. The risk multiplier applies to it like any other.
    hedge = bool(sig.get("hedge"))
    tick = mt5.symbol_info_tick(sym)
    price = tick.ask if buy else tick.bid
    req = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": sym,
        "volume": round_volume(sym, lot_for(sig)),
        "type": mt5.ORDER_TYPE_BUY if buy else mt5.ORDER_TYPE_SELL,
        "price": price,
        "deviation": 50,
        "magic": MAGIC,
        "comment": f"OG {sig['id'][:8]}{' H' if hedge else ''}",
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": filling(sym),
    }
    # Stop loss and take profit at the broker on every trade (the Boss, 2026-12-05). The take profit is the signal's
    # last target: on a runner the copier still closes half at TP1 itself.
    req["sl"] = float(sig["stopNow"])
    tp = sig.get("tp3") or sig.get("tp1")
    if tp:
        req["tp"] = float(tp)
    ok, res = send(req, f"open {sig['direction']} {req['volume']} {sym} at {price}")
    if not ok:
        return None
    if DRY_RUN:
        return {"ticket": -1, "volume": req["volume"]}
    # The position's ticket is the order's ticket on hedging accounts; look it up to be sure.
    time.sleep(0.5)
    for p in mt5.positions_get(symbol=sym) or []:
        if p.magic == MAGIC and p.comment.startswith(f"OG {sig['id'][:8]}"):
            return {"ticket": p.ticket, "volume": p.volume}
    return {"ticket": res.order, "volume": req["volume"]}


def close(ticket, sym, volume, why):
    if ticket <= 0 and not DRY_RUN:
        return True  # a pretend trade from a dry run: nothing to close
    p = position(ticket) if ticket > 0 else None
    if ticket > 0 and p is None:
        return True  # already gone (closed by hand or by a broker stop)
    vol = round_volume(sym, min(volume, p.volume) if p else volume)
    buy = (p.type == mt5.POSITION_TYPE_BUY) if p else True
    tick = mt5.symbol_info_tick(sym)
    req = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": sym,
        "volume": vol,
        "type": mt5.ORDER_TYPE_SELL if buy else mt5.ORDER_TYPE_BUY,
        "position": ticket,
        "price": tick.bid if buy else tick.ask,
        "deviation": 50,
        "magic": MAGIC,
        "comment": "OG close",
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": filling(sym),
    }
    ok, _ = send(req, f"close {vol} {sym} ({why})")
    return ok


def lock_stop(ticket, sym, mine):
    """The profit lock's stop price for an open position, or None (the Boss, 2026-12-05).

    Above LOCK_FROM_USD in profit, the stop locks LOCK_SHARE of the best profit seen (kept in the state, so it
    only ever rises). The price comes from the position's own dollars per point, so it works on any symbol.
    """
    p = position(ticket)
    if p is None:
        return None
    profit = float(p.profit)
    mine["peak"] = max(float(mine.get("peak", 0.0)), profit)
    if mine["peak"] <= LOCK_FROM_USD:
        return None
    tick = mt5.symbol_info_tick(sym)
    buy = p.type == mt5.POSITION_TYPE_BUY
    close_price = tick.bid if buy else tick.ask
    side = 1 if buy else -1
    moved = (close_price - p.price_open) * side
    if moved <= 0 or profit <= 0:
        return None
    per_point = profit / moved  # dollars for one unit of price move on this position
    keep = mine["peak"] * LOCK_SHARE
    return p.price_open + side * keep / per_point


def move_stop(ticket, sym, stop):
    p = position(ticket)
    if p is None or abs((p.sl or 0) - stop) < 1e-9:
        return
    send(
        {"action": mt5.TRADE_ACTION_SLTP, "symbol": sym, "position": ticket, "sl": float(stop), "tp": p.tp},
        f"move stop to {stop}",
    )


# ── the loop ───────────────────────────────────────────────────────────────
def apply_remote(settings):
    """Settings set on the server (site_content copy.settings) win over config.ini."""
    global PAUSED, LOT_SETTING, LOT, LOT_BAND, MARKETS, MAX_OPEN, BASE_MAX_OPEN, MAX_LATE_MINUTES
    global USE_BROKER_STOP, REMOTE, HFT, HOLD_MIN
    settings = settings or {}
    if settings == REMOTE:
        return
    REMOTE = settings
    PAUSED = bool(settings.get("paused", False))
    band = settings.get("lotBand")
    lot = settings.get("lot")
    # A band is the lot control on the card; a fixed lot or "bot" still work too.
    if band in LOT_BANDS:
        LOT_SETTING, LOT_BAND = "band", band
    elif lot == "bot":
        LOT_SETTING, LOT = "bot", 0.02
    elif isinstance(lot, (int, float)) and lot > 0:
        LOT_SETTING, LOT = str(lot), float(lot)
    if isinstance(settings.get("markets"), list):
        wanted = [str(m).upper() for m in settings["markets"]]
        for m in wanted:
            if m not in SYMBOLS:
                SYMBOLS[m] = c.get(f"symbol_{m}", m)
        MARKETS = [m for m in wanted if find_symbol(m) or DRY_RUN]
    if isinstance(settings.get("maxOpen"), int):
        BASE_MAX_OPEN = settings["maxOpen"]
    if isinstance(settings.get("maxLateMinutes"), (int, float)):
        MAX_LATE_MINUTES = settings["maxLateMinutes"]
    # (useBrokerStop is ignored: the stop and take profit always go on the broker now, 2026-12-05.)
    HFT = settings.get("hft") is True
    hold = settings.get("holdMin")
    HOLD_MIN = int(hold) if isinstance(hold, (int, float)) and 0 <= hold <= 60 else 0
    # High-frequency mode lifts it to at least 20; turned off, it's back.
    # High-frequency mode: no cap on open trades.
    MAX_OPEN = float("inf") if HFT else BASE_MAX_OPEN
    if LOT_SETTING == "band":
        size = f"the {LOT_BAND} lot band {LOT_BANDS[LOT_BAND]}"
    elif LOT_SETTING == "bot":
        size = "the bot's lot"
    else:
        size = f"{LOT} lots"
    log(
        f"Remote settings: {'PAUSED (managing open trades only), ' if PAUSED else ''}"
        f"{', '.join(MARKETS) or 'no markets'} at {size}, {'no cap on' if HFT else f'max {MAX_OPEN}'} open, "
        f"broker stop {'on' if USE_BROKER_STOP else 'off'}, "
        f"{f'hold {HOLD_MIN} min' if HOLD_MIN else 'no hold time'}"
    )


# ── connecting from the dashboard (no token in config.ini) ──────────────────
def mt5_account():
    """The MT5 login number now logged in, as text, or ""."""
    try:
        info = mt5.account_info()
        return str(info.login) if info else ""
    except Exception:
        return ""


def save_link(token):
    """Keep the connected access next to the bot, so it never asks again."""
    global TOKEN, FROM_LINK
    TOKEN = str(token)
    FROM_LINK = True
    tmp = LINK_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"token": TOKEN, "linked": datetime.now(timezone.utc).isoformat()}, f)
    os.replace(tmp, LINK_FILE)


def link_from_dashboard():
    """Show a code, open the member's OG Signals dashboard and wait until they
    press Connect there; then keep the access in link.json and carry on."""
    global TOKEN, FROM_LINK
    account = ""
    try:
        info = mt5.account_info()
        if info:
            account = str(info.login)
    except Exception:
        pass
    while True:
        try:
            r = requests.post(
                LINK_URL,
                json={"action": "start", "stick": STICK, "host": platform.node()[:60], "account": account},
                timeout=15,
            )
            start = r.json()
        except (requests.RequestException, ValueError):
            log("Can't reach OG B0T to connect. Trying again in 15s...")
            time.sleep(15)
            continue
        if not start.get("ok"):
            log("OG B0T is busy. Trying again in 30s...")
            time.sleep(30)
            continue
        code, secret, url = start["code"], start["secret"], start["url"]
        wait = max(2, int(start.get("pollSeconds") or 3))
        opened = False
        try:
            opened = bool(webbrowser.open(url))
        except Exception:
            opened = False
        print("", flush=True)
        print("  ==============================================", flush=True)
        print("    CONNECTING YOUR OG SIGNAL BOT", flush=True)
        if opened:
            print("    Your dashboard is opening. Sign in and it connects by", flush=True)
            print("    itself, then shows 'Connected'. Nothing to type here.", flush=True)
        else:
            print("    Open your dashboard, sign in and it connects by itself:", flush=True)
        print("", flush=True)
        print(f"    On this PC:  {url}", flush=True)
        print("    On your phone, scan this (sign in and it connects):", flush=True)
        print("", flush=True)
        show_qr(url)
        print("  ==============================================", flush=True)
        print("    Waiting for you to sign in...", flush=True)
        print("", flush=True)
        while True:
            time.sleep(wait)
            try:
                got = requests.post(
                    LINK_URL, json={"action": "poll", "code": code, "secret": secret}, timeout=15
                ).json()
            except (requests.RequestException, ValueError):
                continue
            status = got.get("status")
            if status == "waiting":
                continue
            if status == "linked" and len(str(got.get("token", ""))) >= 24:
                TOKEN = str(got["token"])
                FROM_LINK = True
                tmp = LINK_FILE + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump({"token": TOKEN, "linked": datetime.now(timezone.utc).isoformat()}, f)
                os.replace(tmp, LINK_FILE)
                log("Connected to your OG Signals account. Starting to copy.")
                return
            if status == "refused":
                log(got.get("message") or "That account can't use the OG SIGNAL BOT yet.")
                log(f"Don't have the OG SIGNAL BOT yet? Get it here: {STORE_URL}")
                time.sleep(30)
            else:
                log("The code ran out. Here's a new one.")
            break


def forget_link():
    global TOKEN
    TOKEN = ""
    try:
        os.remove(LINK_FILE)
    except OSError:
        pass


# ── remote files: run the dashboard's file commands on the member's PC (every drive) ────
def _rfs_clean(p):
    """A path from the server, already checked for control characters there. "" means the drive list."""
    if p is None:
        return ""
    p = str(p)
    if "\x00" in p:
        return None
    return p.strip()


def _rfs_drive_roots():
    """Every drive on this PC (the member browses their whole machine on purpose, the Boss 2026-12-06)."""
    out = []
    if os.name == "nt":
        for letter in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
            root = f"{letter}:\\"
            if os.path.exists(root):
                out.append({"name": f"{letter}:", "dir": True, "size": 0, "at": "", "path": root})
    else:
        out.append({"name": "/", "dir": True, "size": 0, "at": "", "path": "/"})
    return out


def _rfs_entries(path):
    out = []
    with os.scandir(path) as it:
        for e in it:
            try:
                is_dir = e.is_dir()
                st = e.stat()
                out.append(
                    {
                        "name": e.name,
                        "dir": is_dir,
                        "size": 0 if is_dir else int(st.st_size),
                        "at": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(),
                        "path": os.path.join(path, e.name),
                    }
                )
            except OSError:
                continue
    return out


def _rfs_run_one(cmd):
    # It's the member's own PC and their own account, and they switched this on themselves, so there is no
    # base folder to stay inside: the explorer reaches every drive. The bot still only ever lists, reads and
    # writes files — it never runs anything it is sent.
    cid = cmd.get("id")
    op = cmd.get("op")
    path = _rfs_clean(cmd.get("path"))
    if cid is None or op is None or path is None:
        return {"id": cid or "?", "ok": False, "error": "bad path"}
    try:
        if op == "list":
            if path == "":
                return {"id": cid, "ok": True, "op": "list", "path": "", "entries": _rfs_drive_roots()}
            if not os.path.isdir(path):
                return {"id": cid, "ok": False, "error": "not a folder"}
            return {"id": cid, "ok": True, "op": "list", "path": path, "entries": _rfs_entries(path)}
        if path == "":
            return {"id": cid, "ok": False, "error": "no target"}
        if op == "mkdir":
            name = _rfs_clean(cmd.get("name"))
            if not name:
                return {"id": cid, "ok": False, "error": "no name"}
            os.makedirs(os.path.join(path, name), exist_ok=True)
            return {"id": cid, "ok": True, "op": "mkdir"}
        if op == "delete":
            if os.path.isdir(path):
                shutil.rmtree(path)
            else:
                os.remove(path)
            return {"id": cid, "ok": True, "op": "delete"}
        if op == "rename":
            to = _rfs_clean(cmd.get("to"))
            if not to:
                return {"id": cid, "ok": False, "error": "bad target"}
            parent = os.path.dirname(to)
            if parent:
                os.makedirs(parent, exist_ok=True)
            os.replace(path, to)
            return {"id": cid, "ok": True, "op": "rename"}
        if op == "get":  # pull a file from this PC up to the member's phone
            url = cmd.get("url")
            if not isinstance(url, str) or not url.startswith("https://"):
                return {"id": cid, "ok": False, "error": "no link"}
            if not os.path.isfile(path):
                return {"id": cid, "ok": False, "error": "not a file"}
            if os.path.getsize(path) > RFS_MAX_BYTES:
                return {"id": cid, "ok": False, "error": "file too big (max 50 MB)"}
            with open(path, "rb") as f:
                up = requests.put(
                    url, data=f, headers={"content-type": "application/octet-stream", "x-upsert": "true"}, timeout=120
                )
            if up.status_code >= 300:
                return {"id": cid, "ok": False, "error": "upload failed"}
            return {"id": cid, "ok": True, "op": "get"}
        if op == "put":  # push a file from the member's phone down to this PC, into folder `path`
            url = cmd.get("url")
            name = _rfs_clean(cmd.get("name"))
            if not isinstance(url, str) or not url.startswith("https://") or not name:
                return {"id": cid, "ok": False, "error": "no link"}
            dn = requests.get(url, timeout=120)
            if dn.status_code >= 300:
                return {"id": cid, "ok": False, "error": "download failed"}
            if len(dn.content) > RFS_MAX_BYTES:
                return {"id": cid, "ok": False, "error": "file too big (max 50 MB)"}
            os.makedirs(path, exist_ok=True)
            target = os.path.join(path, name)
            tmp = target + ".part"
            with open(tmp, "wb") as f:
                f.write(dn.content)
            os.replace(tmp, target)
            return {"id": cid, "ok": True, "op": "put"}
        return {"id": cid, "ok": False, "error": "unknown op"}
    except OSError as e:
        return {"id": cid, "ok": False, "error": str(e)[:200]}


def handle_rfs(commands):
    if not commands or not isinstance(commands, list):
        return
    for cmd in commands[:20]:
        if not isinstance(cmd, dict):
            continue
        result = _rfs_run_one(cmd)
        try:
            requests.post(RFS_URL, headers={"x-copy-token": TOKEN}, json={"result": result}, timeout=120)
        except requests.RequestException:
            pass


# ── remote screen: show this desktop on the member's phone and take their taps/typing (the Boss, 2026-12-06)
# Only ever runs when the dashboard asks (a frame or an input batch arrives in the feed). It views the screen
# and moves the pointer/keyboard — it starts nothing. Windows only (Pillow for the grab, user32 for input).
RDS_MAX_W = 1280  # frames are shrunk to this width before upload, to keep them small and quick

# Virtual-key codes for the keys the dashboard can send (remote-screen.ts SCREEN_KEYS).
_VK = {
    "enter": 0x0D, "esc": 0x1B, "tab": 0x09, "backspace": 0x08, "delete": 0x2E,
    "up": 0x26, "down": 0x28, "left": 0x25, "right": 0x27, "home": 0x24, "end": 0x23,
    "pageup": 0x21, "pagedown": 0x22, "space": 0x20, "win": 0x5B,
}


def _grab_jpeg():
    """A JPEG of the desktop, shrunk to RDS_MAX_W wide. Returns bytes, or None if it can't grab."""
    try:
        from PIL import ImageGrab

        img = ImageGrab.grab()
        w, h = img.size
        if w > RDS_MAX_W:
            img = img.resize((RDS_MAX_W, max(1, int(h * RDS_MAX_W / w))))
        buf = io.BytesIO()
        img.convert("RGB").save(buf, "JPEG", quality=50)
        return buf.getvalue()
    except Exception:
        return None


def _send_unicode(ch):
    """Type one character, whatever it is, via SendInput with KEYEVENTF_UNICODE."""
    import ctypes
    from ctypes import wintypes

    class _KI(ctypes.Structure):
        _fields_ = [
            ("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD), ("dwExtraInfo", ctypes.POINTER(ctypes.c_ulong)),
        ]

    class _IN(ctypes.Structure):
        _fields_ = [("type", wintypes.DWORD), ("ki", _KI)]

    for flags in (0x0004, 0x0004 | 0x0002):  # UNICODE down, then UNICODE|KEYUP
        inp = _IN(1, _KI(0, ord(ch), flags, 0, None))
        ctypes.windll.user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(inp))


def _screen_input(events):
    """Carry out a batch of taps, scrolls and typing on this PC's primary screen. Windows only."""
    import ctypes

    u = ctypes.windll.user32
    sw = u.GetSystemMetrics(0) or 1
    sh = u.GetSystemMetrics(1) or 1
    btn = {
        "left": (0x0002, 0x0004),
        "right": (0x0008, 0x0010),
        "middle": (0x0020, 0x0040),
    }
    for e in events:
        if not isinstance(e, dict):
            continue
        t = e.get("t")
        try:
            if t in ("move", "click", "scroll"):
                u.SetCursorPos(int(float(e.get("x", 0)) * sw), int(float(e.get("y", 0)) * sh))
            if t == "click":
                down, up = btn.get(e.get("button", "left"), btn["left"])
                taps = 2 if e.get("double") else 1
                for _ in range(taps):
                    u.mouse_event(down, 0, 0, 0, 0)
                    u.mouse_event(up, 0, 0, 0, 0)
            elif t == "scroll":
                u.mouse_event(0x0800, 0, 0, int(e.get("dy", 0)) * 120, 0)  # MOUSEEVENTF_WHEEL
            elif t == "text":
                for ch in str(e.get("s", "")):
                    _send_unicode(ch)
            elif t == "key":
                vk = _VK.get(e.get("k"))
                if vk:
                    u.keybd_event(vk, 0, 0, 0)
                    u.keybd_event(vk, 0, 2, 0)  # KEYEVENTF_KEYUP
        except Exception:
            continue


def handle_rds(commands):
    """Screen commands from the member's dashboard: upload a fresh frame, or apply input. Never raises."""
    if not commands or not isinstance(commands, list):
        return
    for cmd in commands[:8]:
        if not isinstance(cmd, dict):
            continue
        try:
            if cmd.get("op") == "frame":
                url = cmd.get("url")
                data = _grab_jpeg() if isinstance(url, str) and url.startswith("https://") else None
                if data:
                    requests.put(
                        url,
                        data=data,
                        headers={"content-type": "image/jpeg", "x-upsert": "true"},
                        timeout=60,
                    )
            elif cmd.get("op") == "input":
                evs = cmd.get("events")
                if os.name == "nt" and isinstance(evs, list):
                    _screen_input(evs)
        except Exception:
            continue


def fetch():
    if len(TOKEN) < 24:
        link_from_dashboard()
    headers = {"x-copy-token": TOKEN}
    # Tell the server this account's balance, so the signals chat sizes gold
    # by the same balance this copier does.
    bal = account_balance()
    if bal is not None:
        headers["x-copy-balance"] = f"{bal:.2f}"
    # Which stick, MT5 account and copy this is (a user's key is locked to one
    # stick and one account, and runs one copy at a time).
    headers["x-copy-stick"] = STICK
    headers["x-copy-instance"] = INSTANCE
    global LAST_LOGIN
    try:
        info = mt5.account_info()
        if info:
            LAST_LOGIN = str(info.login)
    except Exception:
        info = None
    # The account it was last logged in to, so a logged-out MT5 still checks in (and the page says why).
    if LAST_LOGIN:
        headers["x-copy-account"] = LAST_LOGIN
    # This PC's health for the member's Bot page: MT5 logged in, Algo Trading on, the latest error.
    headers["x-copy-logged-in"] = "1" if info else "0"
    headers["x-copy-updates"] = "1" if CAN_UPDATE else "0"
    try:
        term = mt5.terminal_info()
        if term is not None:
            headers["x-copy-trade-allowed"] = "1" if term.trade_allowed else "0"
    except Exception:
        pass
    # About once a minute: this copier's closed trades, for the member's Results page.
    global LAST_CLOSED_AT
    if time.time() - LAST_CLOSED_AT >= CLOSED_EVERY:
        LAST_CLOSED_AT = time.time()
        closed = closed_trades()
        if closed is not None:
            headers["x-copy-closed"] = closed
    if LAST_ERROR:
        headers["x-copy-error"] = "".join(ch for ch in str(LAST_ERROR) if 32 <= ord(ch) < 127)[:150]
    global ACCESS_NOTE, ACCESS
    r = requests.get(FEED_URL, headers=headers, timeout=10)
    if r.status_code == 403:
        try:
            refused = r.json()
        except ValueError:
            if FROM_LINK:
                # The dashboard access was replaced or removed: connect again.
                log("This bot's access stopped working. Connect it again from your dashboard.")
                forget_link()
                return None
            sys.exit("The feed said Forbidden: check the token in config.ini.")
        message = refused.get("message") or "Access refused."
        if refused.get("reason") == "running_elsewhere":
            # Most likely this copier was just restarted: wait for the old
            # check-in to lapse, then carry on.
            if ACCESS_NOTE != message:
                log(f"{message} Waiting...")
                ACCESS_NOTE = message
            time.sleep(15)
            return None
        sys.exit(message)
    r.raise_for_status()
    body = r.json()
    access = body.get("access")
    ACCESS = access if isinstance(access, dict) else None
    note = None
    if isinstance(access, dict) and (not access.get("ok") or access.get("paused")):
        note = access.get("message")
    if note != ACCESS_NOTE:
        log(note or "Access is active again.")
        ACCESS_NOTE = note
    handle_rfs(body.get("rfs"))
    handle_rds(body.get("rds"))
    apply_remote(body.get("settings"))
    return body["signals"]


def minutes_since(iso):
    t = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return (datetime.now(timezone.utc) - t).total_seconds() / 60


def hold_expired(opened_at, now, hold_min):
    """Whether a trade opened at opened_at (unix seconds) has passed the hold time. Off when hold_min is 0."""
    if not hold_min or hold_min <= 0 or not opened_at:
        return False
    return now - opened_at >= hold_min * 60


def hit_stop(sig, sym):
    tick = mt5.symbol_info_tick(sym)
    if sig["direction"] == "BUY":
        return tick.bid <= sig["stopNow"]
    return tick.ask >= sig["stopNow"]


def step(state):
    close_at_loss_cap()
    signals = fetch()
    if signals is None:  # waiting for access: nothing to do this pass
        return
    by_id = {s["id"]: s for s in signals}
    for sig in reversed(signals):  # oldest first
        if sig["market"] not in SYMBOLS:
            continue
        sym = SYMBOLS[sig["market"]]
        mine = state.get(sig["id"])
        if mine is None:
            if not (sig["active"] and sig["filled"]):
                continue
            # Paused, or a market switched off: no new trades (open ones are
            # still managed below). Not marked, so it's taken if resumed in time.
            if PAUSED or sig["market"] not in MARKETS:
                continue
            if sig["halfClosed"] or minutes_since(sig["createdAt"]) > MAX_LATE_MINUTES:
                state[sig["id"]] = {"skipped": True}
                continue
            # lot = bot copies exactly what the Copy Trader B0T copies: a
            # signal the bot took no lot on isn't copied here either.
            if LOT_SETTING == "bot" and not sig.get("lots"):
                state[sig["id"]] = {"skipped": True}
                log(f"skip {sig['direction']} {sig['market']}: the bot took no lot on it")
                continue
            if sum(1 for v in state.values() if v.get("ticket") and not v.get("closed")) >= MAX_OPEN:
                continue
            if hit_stop(sig, sym):
                state[sig["id"]] = {"skipped": True}
                continue
            opened = open_trade(sig, sym)
            if opened:
                state[sig["id"]] = {
                    **opened,
                    "symbol": sym,
                    "half": False,
                    "closed": False,
                    "openedAt": time.time(),
                }
            continue
        if mine.get("skipped") or mine.get("closed"):
            continue
        ticket, vol = mine["ticket"], mine["volume"]
        if not sig["active"]:
            if close(ticket, sym, vol, f"signal over: {sig['status']}"):
                mine["closed"] = True
            continue
        if hit_stop(sig, sym):
            if close(ticket, sym, vol, f"stop {sig['stopNow']} reached"):
                mine["closed"] = True
            continue
        # Trades opened before this version have no openedAt: they're left to the signal.
        # Hold time only closes a trade that isn't losing (the Boss, 2026-12-11: the hold setting "doesn't
        # close negative trades"). A trade in the red when the hold time is up keeps running on its stop and
        # take profit, so it isn't timed out into a loss; it's still managed (trail, half close) below.
        if hold_expired(mine.get("openedAt"), time.time(), HOLD_MIN):
            p = position(ticket) if ticket > 0 else None
            net = (float(p.profit) + float(p.swap)) if p is not None else 0.0
            if net >= 0:
                if close(ticket, sym, mine["volume"], f"hold time up ({HOLD_MIN} min)"):
                    mine["closed"] = True
                continue
            # Negative: leave it open and fall through to the stop management below.
        if sig["halfClosed"] and not mine["half"]:
            half = round_volume(sym, vol / 2)
            if half < vol and close(ticket, sym, half, "TP1: half closed"):
                mine["half"] = True
                mine["volume"] = round(vol - half, 8)
            else:
                mine["half"] = True  # too small to split: the whole lot rides the trail
        if ticket > 0:
            # The signal's stop, or the profit lock when that's better (never loosened).
            stop = float(sig["stopNow"])
            locked = lock_stop(ticket, sym, mine)
            if locked is not None:
                better = locked > stop if sig["direction"] == "BUY" else locked < stop
                if better:
                    stop = locked
            p = position(ticket)
            if p is not None and p.sl:
                # Never move the broker stop backwards.
                if sig["direction"] == "BUY":
                    stop = max(stop, p.sl)
                else:
                    stop = min(stop, p.sl)
            move_stop(ticket, sym, round(stop, mt5.symbol_info(sym).digits))
    # Signals that dropped out of the feed (over a day old): close what's left,
    # then forget them.
    for sid in list(state):
        if sid in by_id:
            continue
        mine = state[sid]
        if mine.get("ticket") and not mine.get("closed") and not mine.get("skipped"):
            if not close(mine["ticket"], mine["symbol"], mine["volume"], "signal expired"):
                continue
        del state[sid]
    save_state(state)


def closed_trades():
    """This copier's trades closed in the last week, newest first (at most 20), for the Results page.

    Each is ticket|symbol|B or S|net|close time, net being profit + swap + commission, so the
    spread is already in it (a buy closes on the bid, a sell on the ask). None when MT5 can't say.
    """
    try:
        end = datetime.now() + timedelta(days=1)
        deals = mt5.history_deals_get(end - timedelta(days=8), end) or []
        still_open = {p.ticket for p in (mt5.positions_get() or [])}
    except Exception:
        return None
    trades = {}
    for d in deals:
        if d.magic != MAGIC or not d.position_id or d.position_id in still_open:
            continue
        t = trades.setdefault(d.position_id, {"net": 0.0, "side": None, "sym": d.symbol, "at": 0, "out": False})
        t["net"] += d.profit + d.swap + d.commission
        if d.entry == mt5.DEAL_ENTRY_IN:
            t["side"] = "B" if d.type == mt5.DEAL_TYPE_BUY else "S"
        elif d.entry in (mt5.DEAL_ENTRY_OUT, mt5.DEAL_ENTRY_OUT_BY):
            t["out"] = True
            t["at"] = max(t["at"], int(d.time))
            if t["side"] is None:
                t["side"] = "S" if d.type == mt5.DEAL_TYPE_BUY else "B"
    done = sorted((p for p in trades.items() if p[1]["out"] and p[1]["side"]), key=lambda p: -p[1]["at"])[:20]
    clean = lambda v: "".join(ch for ch in str(v) if ch.isalnum() or ch in "._-")[:16]
    return ";".join(f"{pid}|{clean(t['sym'])}|{t['side']}|{t['net']:.2f}|{t['at']}" for pid, t in done)


def today_profit():
    """What this copier's closed trades made today (profit, swap and commission)."""
    try:
        start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        deals = mt5.history_deals_get(start, datetime.now()) or []
        return round(sum(d.profit + d.swap + d.commission for d in deals if d.magic == MAGIC), 2)
    except Exception:
        return None


def write_status(state, error=None):
    """A small file the stick's app reads for its dashboard. Never raises."""
    try:
        info = mt5.account_info()
        status = {
            "at": datetime.now(timezone.utc).isoformat(),
            "account": str(info.login) if info else None,
            "server": info.server if info else None,
            "balance": round(float(info.balance), 2) if info else None,
            "equity": round(float(info.equity), 2) if info else None,
            "currency": info.currency if info else None,
            "open": sum(1 for v in state.values() if v.get("ticket") and not v.get("closed")),
            "today": today_profit(),
            "paused": bool(PAUSED),
            "dry_run": bool(DRY_RUN),
            "access": ACCESS,
            "note": ACCESS_NOTE,
            "error": error,
        }
        tmp = STATUS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(status, f)
        os.replace(tmp, STATUS_FILE)
    except Exception:
        pass


def file_sha(path):
    try:
        with open(path, "rb") as f:
            return hashlib.sha256(f.read()).hexdigest()
    except OSError:
        return ""


def fetch_checked(name, want):
    """A served file whose sha256 is want (hex), or None (a cached or cut-short copy: try again later)."""
    body = requests.get(f"{FILES_URL}/{name}", params={"v": want[:12]}, timeout=30).content
    return body if hashlib.sha256(body).hexdigest() == want else None


def starter_swaps():
    """Whether the starter running this copy swaps itself for START OG SIGNAL BOT.bat.new (2026-12-06 on)."""
    try:
        with open(STARTER, encoding="utf-8", errors="ignore") as f:
            return "%~f0.new" in f.read()
    except OSError:
        return False


def update_available():
    """What changed on the site, checked: {"copier": bytes} and/or {"starter": bytes}; {} when up to date.
    Never raises."""
    if not CAN_UPDATE:
        return {}
    try:
        with open(CHECKED_FILE, "w", encoding="utf-8") as f:
            f.write(datetime.now(timezone.utc).isoformat())
        info = requests.get(f"{FILES_URL}/version.json", timeout=10).json()
        out = {}
        want = str(info.get("copier") or "")
        if len(want) == 64 and want != file_sha(SELF):
            body = fetch_checked("og_copier.py", want)
            if body is None:
                return {}
            compile(body, SELF, "exec")  # never swap in a file that won't run
            out["copier"] = body
        # The starter can't be swapped while it runs: it's left as START OG SIGNAL BOT.bat.new and the
        # starter takes it on its next loop. Only for starters that know how (else it would loop forever).
        bat = str(info.get("starter") or "")
        if len(bat) == 64 and os.path.exists(STARTER) and bat != file_sha(STARTER) and starter_swaps():
            if bat != file_sha(STARTER + ".new"):
                body = fetch_checked("starter.bat", bat)
                if body is not None:
                    out["starter"] = body
        req = str(info.get("requirements") or "")
        path = os.path.join(HERE, "requirements.txt")
        if out and len(req) == 64 and req != file_sha(path):
            text = fetch_checked("requirements.txt", req)
            if text is None:
                return {}
            with open(path + ".new", "wb") as f:
                f.write(text)
            done = subprocess.run(
                [sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", path + ".new"],
                timeout=600,
            )
            if done.returncode != 0:
                log("update: the new packages wouldn't install, staying on this version for now")
                return {}
            os.replace(path + ".new", path)
        return out
    except Exception as e:  # an update must never stop the copier
        log(f"update check skipped ({e.__class__.__name__})")
        return {}


def apply_update(new):
    """Keeps the old copier as og_copier.py.bak and puts the new one in its place; leaves a new starter
    next to the old one for the starter to take."""
    if "starter" in new:
        with open(STARTER + ".new", "wb") as f:
            f.write(new["starter"])
    if "copier" not in new:
        return
    tmp = SELF + ".new"
    with open(tmp, "wb") as f:
        f.write(new["copier"])
    try:
        if os.path.exists(SELF + ".bak"):
            os.remove(SELF + ".bak")
        os.replace(SELF, SELF + ".bak")
    except OSError:
        pass
    os.replace(tmp, SELF)


def update_now(state=None):
    """Checks for a new version and, when there is one, installs it and exits for the starter to restart."""
    new = update_available()
    if not new:
        return
    if state is not None:
        save_state(state)
    apply_update(new)
    log("A new version of the OG SIGNAL BOT is installed. Restarting (open trades stay open)...")
    try:
        mt5.shutdown()
    except Exception:
        pass
    sys.exit(UPDATE_EXIT)


def checked_recently(seconds):
    try:
        return time.time() - os.path.getmtime(CHECKED_FILE) < seconds
    except OSError:
        return False


# ---- No set-up by hand (Windows): MetaTrader 5, Algo Trading and the desktop shortcut ----

SETUP = __name__ == "__main__" and os.name == "nt" and not getattr(sys, "frozen", False)
MT5_INSTALLER = "https://www.vantagemarkets.com/files/download-20180830/MT5_Windows/"
SIGNALS_SHORTCUT = "https://signals.ogbot.co.uk/"
# Where to send a member who doesn't have the bot yet (the Boss, 2026-12-06: "direct them to store to buy it").
STORE_URL = "https://signals.ogbot.co.uk/store"
ALGO_INI = os.path.join(HERE, "og_mt5.ini")
SETUP_FILE = os.path.join(HERE, "setup_tried.json")
# One folder on this PC for everything the bot keeps, so a member can delete all bot content in one go
# (the Boss, 2026-12-06). Created on the drive the bot was started from; the member can move it at first run.
STORE_FOLDER = "COPY TRADER BOT.files"


def show_qr(url):
    """Print a QR for the link so the member can scan it with their phone (the Boss, 2026-12-06). Quietly
    does nothing if the qrcode package isn't there yet (the URL is printed too, so they can still open it)."""
    try:
        import qrcode

        qr = qrcode.QRCode(border=1)
        qr.add_data(url)
        qr.make(fit=True)
        qr.print_ascii(invert=True)
    except Exception:
        pass


def setup_tried(what, seconds):
    """True when what was tried in the last seconds; otherwise notes it as tried now."""
    try:
        with open(SETUP_FILE, encoding="utf-8") as f:
            seen = json.load(f)
    except (OSError, ValueError):
        seen = {}
    if time.time() - float(seen.get(what, 0)) < seconds:
        return True
    seen[what] = time.time()
    try:
        with open(SETUP_FILE, "w", encoding="utf-8") as f:
            json.dump(seen, f)
    except OSError:
        pass
    return False


def find_terminal():
    """MetaTrader 5's terminal64.exe on this PC (Vantage's first), or None."""
    if MT5_PATH and os.path.exists(MT5_PATH):
        return MT5_PATH
    found = []
    for root in {os.environ.get(k) for k in ("ProgramFiles", "ProgramW6432", "ProgramFiles(x86)")}:
        if not root or not os.path.isdir(root):
            continue
        try:
            for name in os.listdir(root):
                exe = os.path.join(root, name, "terminal64.exe")
                if os.path.isfile(exe):
                    found.append(exe)
        except OSError:
            continue
    found.sort(key=lambda p: "vantage" not in p.lower())
    return found[0] if found else None


def terminal_running():
    try:
        out = subprocess.run(
            ["tasklist", "/fi", "imagename eq terminal64.exe"], capture_output=True, text=True, timeout=20
        ).stdout
        return "terminal64.exe" in out.lower()
    except Exception:
        return False


def _setup_json():
    try:
        with open(SETUP_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _setup_set(key, value):
    seen = _setup_json()
    seen[key] = value
    try:
        with open(SETUP_FILE, "w", encoding="utf-8") as f:
            json.dump(seen, f)
    except OSError:
        pass


def _desktop_dir():
    """This PC's Desktop folder (never raises)."""
    try:
        import ctypes

        buf = ctypes.create_unicode_buffer(260)
        ctypes.windll.shell32.SHGetFolderPathW(None, 0x10, None, 0, buf)  # CSIDL_DESKTOPDIRECTORY
        if buf.value and os.path.isdir(buf.value):
            return buf.value
    except Exception:
        pass
    fallback = os.path.join(os.path.expanduser("~"), "Desktop")
    return fallback if os.path.isdir(fallback) else os.path.expanduser("~")


def _default_store_parent():
    """Where COPY TRADER BOT.files goes by default: Downloads on the drive the bot was started from."""
    drive = os.path.splitdrive(os.path.abspath(HERE))[0]
    home_dl = os.path.join(os.path.expanduser("~"), "Downloads")
    if drive and os.path.splitdrive(home_dl)[0].upper() == drive.upper() and os.path.isdir(home_dl):
        return home_dl
    if drive:
        return os.path.join(drive + os.sep, "Downloads")
    return os.path.join(os.path.expanduser("~"), "Downloads")


def storage_base():
    """The COPY TRADER BOT.files folder, remembered once chosen (first run)."""
    saved = _setup_json().get("_storage")
    if saved:
        return saved
    return os.path.join(_default_store_parent(), STORE_FOLDER)


# The folders inside COPY TRADER BOT.files, each with a one-line note for the README, so a member browsing
# it from their phone understands what's what (the Boss, 2026-12-06: "organise that folder neatly").
STORE_SUBFOLDERS = {
    "Installation files": "A copy of your bot's zip, the Vantage MetaTrader installer and the shortcuts, so you can reinstall or copy to a USB stick.",
    "MetaTrader 5": "MetaTrader's own data for this bot (logins stay in MetaTrader itself).",
    "From phone": "Files you send here from your phone land in this folder by default.",
    "To phone": "Put files here that you want to pull down to your phone.",
    "Cache": "Scratch space the bot uses. Safe to empty.",
}


def scaffold_storage(base):
    """Create the folder and its neatly-named sub-folders, with a README that explains them. Never raises."""
    try:
        os.makedirs(base, exist_ok=True)
        for name in STORE_SUBFOLDERS:
            os.makedirs(os.path.join(base, name), exist_ok=True)
        readme = os.path.join(base, "READ ME.txt")
        if not os.path.exists(readme):
            lines = [
                "COPY TRADER BOT — your files",
                "",
                "Everything the OG SIGNAL BOT keeps on this PC lives in this one folder,",
                "so you can delete the whole folder to remove all of it in one go.",
                "",
            ]
            for name, note in STORE_SUBFOLDERS.items():
                lines.append(f"  {name}\\  -  {note}")
            lines += [
                "",
                "You can browse and move these files from your phone in the OG Signals app",
                "(Settings - Remote files), once you switch remote access on there.",
            ]
            with open(readme, "w", encoding="utf-8") as f:
                f.write("\r\n".join(lines) + "\r\n")
    except OSError:
        pass


def ensure_storage():
    """Make sure the storage folder exists (default location on first run). Returns its path."""
    base = storage_base()
    scaffold_storage(base)
    if not _setup_json().get("_storage"):
        _setup_set("_storage", base)
    return base


def keep_a_copy(base):
    """Keep a fresh zip of this bot in Installation files, so the member can reinstall or copy to a USB."""
    if setup_tried("keepzip", 7 * 86400):
        return
    try:
        dest = os.path.join(base, "Installation files", "COPY TRADER BOT")
        # zip HERE (the bot folder) without the throwaway bits.
        tmp = dest + ".partial"
        skip = {"__pycache__", ".git"}

        def _filter(names):
            return [
                n
                for n in names
                if n not in skip and not n.endswith((".bak", ".tmp", ".part", ".partial"))
            ]

        import zipfile

        with zipfile.ZipFile(tmp + ".zip", "w", zipfile.ZIP_DEFLATED) as z:
            for root, dirs, files in os.walk(HERE):
                dirs[:] = _filter(dirs)
                for name in _filter(files):
                    full = os.path.join(root, name)
                    z.write(full, os.path.relpath(full, HERE))
        os.replace(tmp + ".zip", dest + ".zip")
    except Exception:
        pass


def remove_metaeditor():
    """Take MetaTrader's MetaEditor shortcut off the desktop (the Boss, 2026-12-06: "it confuses everyone").
    Runs each time, so it stays gone even after a MetaTrader update puts it back. Never raises."""
    try:
        desks = [_desktop_dir(), os.path.join(os.environ.get("PUBLIC", ""), "Desktop")]
        for desk in desks:
            if not desk or not os.path.isdir(desk):
                continue
            for name in os.listdir(desk):
                low = name.lower()
                if low.startswith("metaeditor") and low.endswith((".lnk", ".url")):
                    try:
                        os.remove(os.path.join(desk, name))
                    except OSError:
                        pass
    except Exception:
        pass


def make_shortcuts(base, term):
    """The two shortcuts the member needs, on the desktop and kept in Installation files to copy anywhere
    (the Boss, 2026-12-06): the OG Signals control room, and Vantage MetaTrader. Never raises."""
    inst = os.path.join(base, "Installation files")
    desk = _desktop_dir()
    try:
        os.makedirs(inst, exist_ok=True)
    except OSError:
        pass
    # OG Signals control room (a .url: opens the website).
    url_body = f"[InternetShortcut]\r\nURL={SIGNALS_SHORTCUT}\r\n"
    for folder, once in ((inst, "sc_inst_app"), (desk, "sc_desk_app")):
        link = os.path.join(folder, "OG Signals.url")
        try:
            if os.path.isdir(folder) and not os.path.exists(link) and not setup_tried(once, 10 * 365 * 86400):
                with open(link, "w", encoding="ascii") as f:
                    f.write(url_body)
        except OSError:
            pass
    # Vantage MetaTrader (a tiny .bat launcher, so no extra packages are needed to make a real shortcut).
    if term and os.path.isfile(term):
        bat_body = f'@echo off\r\nstart "" "{term}"\r\n'
        for folder, once in ((inst, "sc_inst_mt5"), (desk, "sc_desk_mt5")):
            link = os.path.join(folder, "Open Vantage MetaTrader.bat")
            try:
                if os.path.isdir(folder) and not os.path.exists(link) and not setup_tried(once, 10 * 365 * 86400):
                    with open(link, "w", encoding="ascii") as f:
                        f.write(bat_body)
            except OSError:
                pass


def first_run_setup():
    """Once, on the first Windows run with a console: let the member choose where the storage folder lives,
    and whether a bot started from a USB stick should run in place or be copied to this PC. Never raises."""
    if not SETUP or _setup_json().get("_setup_done"):
        return
    try:
        tty = bool(sys.stdin and sys.stdin.isatty())
    except Exception:
        tty = False
    if not tty:
        return  # no console to ask in: ensure_storage() uses the default location
    try:
        drive = os.path.splitdrive(os.path.abspath(HERE))[0] or ""
        print("", flush=True)
        print("  ==============================================", flush=True)
        print("    FIRST-TIME SET-UP", flush=True)
        print("  ==============================================", flush=True)
        # USB stick: run in place, or copy everything to this PC first.
        sys_drive = os.environ.get("SystemDrive", "C:")
        if drive and drive.upper() != sys_drive.upper():
            print(f"    You're running from drive {drive}.", flush=True)
            ans = input("    Run in place here (good for a USB stick) [K], or copy to this PC [C]? ").strip().lower()
            if ans.startswith("c") and copy_to_local():
                return  # we relaunched from the local copy; this one exits
        # Where the storage folder lives.
        default = os.path.join(_default_store_parent(), STORE_FOLDER)
        print(f"    Remote storage folder (what your phone sees):", flush=True)
        print(f"      default: {default}", flush=True)
        typed = input("    Press Enter to use that, or type a different folder: ").strip()
        base = os.path.join(typed, STORE_FOLDER) if typed else default
        _setup_set("_storage", base)
    except (EOFError, KeyboardInterrupt):
        pass
    _setup_set("_setup_done", True)


def copy_to_local():
    """Copy the whole bot folder onto this PC's local Downloads and start it there (the Boss, 2026-12-06:
    portable bots that the member would rather run locally). Returns True once the local copy is launched."""
    try:
        dest = os.path.join(os.path.expanduser("~"), "Downloads", "COPY TRADER BOT")
        if os.path.abspath(dest) == os.path.abspath(HERE):
            return False
        log(f"Copying the bot to {dest} ...")
        skip = shutil.ignore_patterns("__pycache__", "*.bak", "*.tmp", "*.part", ".git")
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if os.path.isdir(dest):
            shutil.rmtree(dest, ignore_errors=True)
        shutil.copytree(HERE, dest, ignore=skip)
        starter = os.path.join(dest, "START OG SIGNAL BOT.bat")
        if os.path.isfile(starter):
            os.startfile(starter)  # noqa: S606 - a local copy of our own starter
        else:
            log(f"Copied. Open this folder and run the starter: {dest}")
        return True
    except Exception as e:
        log(f"Couldn't copy to this PC ({e.__class__.__name__}); carrying on from here.")
        return False


def install_mt5():
    """Downloads Vantage's MetaTrader 5 installer and runs it silently. At most once an hour. Keeps the
    installer in COPY TRADER BOT.files so the member can reinstall or copy it to a USB stick."""
    if setup_tried("install", 3600):
        return
    log("MetaTrader 5 isn't on this PC. Installing it from Vantage (one time, a few minutes)...")
    try:
        body = requests.get(MT5_INSTALLER, timeout=300).content
        if body[:2] != b"MZ" or len(body) < 100_000:
            log("The MetaTrader 5 download didn't look right. Trying again later.")
            return
        inst = os.path.join(storage_base(), "Installation files")
        try:
            os.makedirs(inst, exist_ok=True)
            exe = os.path.join(inst, "Vantage MetaTrader 5 setup.exe")
        except OSError:
            exe = os.path.join(tempfile.gettempdir(), "og-vantage-mt5setup.exe")
        with open(exe, "wb") as f:
            f.write(body)
        subprocess.run([exe, "/auto"], timeout=1800)
    except Exception as e:
        log(f"MetaTrader 5 couldn't be installed ({e.__class__.__name__}). Trying again later.")
        return
    for _ in range(60):
        if find_terminal():
            log("MetaTrader 5 is installed. Log in to your account in it once; it remembers you after that.")
            return
        time.sleep(10)


def open_mt5(term, restart=False):
    """Opens MetaTrader 5 with Algo Trading switched on (a start-up config, [Experts] Enabled=1)."""
    try:
        with open(ALGO_INI, "w", encoding="utf-8") as f:
            f.write("[Experts]\nEnabled=1\nAllowLiveTrading=1\nAllowDllImport=0\nAccount=0\nProfile=0\n")
        if restart:
            log("Algo Trading is off: restarting MetaTrader 5 with it switched on...")
            subprocess.run(["taskkill", "/im", "terminal64.exe"], capture_output=True, timeout=30)
            time.sleep(8)
        else:
            log("Opening MetaTrader 5...")
        subprocess.Popen([term, f"/config:{ALGO_INI}"])
        time.sleep(20)
    except Exception as e:
        log(f"MetaTrader 5 couldn't be opened ({e.__class__.__name__})")


def prepare_mt5():
    """Before connecting: the storage folder in place, the two shortcuts made, the MetaEditor shortcut
    removed, and MetaTrader 5 installed and open. Never raises."""
    if not SETUP:
        return
    base = ensure_storage()
    keep_a_copy(base)
    remove_metaeditor()
    term = find_terminal()
    if not term:
        install_mt5()
        term = find_terminal()
    make_shortcuts(base, term)
    if term and not terminal_running():
        open_mt5(term)


def algo_off_fix():
    """Algo Trading off: restart MetaTrader 5 with it on, at most once an hour. True when it tried."""
    term = find_terminal() if SETUP else None
    if not term or setup_tried("algo", 3600):
        return False
    mt5.shutdown()
    open_mt5(term, restart=True)
    return True

def main():
    global LAST_ERROR
    if not checked_recently(10 * 60):
        update_now()  # also when MT5 isn't ready yet, so a fix can still reach this PC
    first_run_setup()  # once: where the storage folder lives, and USB-in-place vs copy-to-this-PC
    prepare_mt5()
    connect()
    if len(TOKEN) < 24:
        # No code to type any more (the Boss, 2026-12-10): open the dashboard straight away and let it
        # connect by itself as soon as the member signs in. The QR and code are shown only as a fallback
        # for a VPS with no browser.
        link_from_dashboard()
    state = load_state()
    size = "the bot's lot for each signal" if LOT_SETTING == "bot" else f"{LOT} lots"
    log(f"Copying {', '.join(MARKETS)} at {size}, every {POLL_SECONDS}s. Ctrl+C to stop.")
    last_status = 0.0
    last_update = time.time() - UPDATE_EVERY + 60  # first check a minute after starting
    while True:
        if time.time() - last_update >= UPDATE_EVERY:
            last_update = time.time()
            update_now(state)
        error = None
        try:
            step(state)
        except requests.RequestException as e:
            error = "The signal feed can't be reached. Trying again."
            log(f"feed not reachable ({e.__class__.__name__}), trying again")
        except Exception as e:  # keep going: one bad pass must not stop the copier
            error = str(e)
            log(f"error: {e}")
        LAST_ERROR = error
        if time.time() - last_status >= 2:
            write_status(state, error)
            last_status = time.time()
        # Once a second in HFT (was 0.5 s): half the requests for the website and its database (the Boss, 2026-12-10).
        time.sleep(1.0 if HFT else POLL_SECONDS)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        log("Stopped. Open trades stay open: start it again to keep managing them.")
    finally:
        mt5.shutdown()
