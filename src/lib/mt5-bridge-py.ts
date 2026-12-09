// The MT5 price helper (signal plan step 2), written to the Boss's PC by the OG SIGNAL ENGINE and run in his
// Windows session beside Vantage MetaTrader 5 (the "OG MT5 Bridge" task). Read only: quotes, candles, the
// symbol list and the terminal's state, on 127.0.0.1 with a key. It never places, changes or closes a trade.
// Times go out in UTC (MT5 counts in the broker's clock).

export const MT5_BRIDGE_PORT = 7778;

export const MT5_BRIDGE_PY = String.raw`# OG MT5 Bridge: read-only Vantage prices for the OG SIGNAL ENGINE (127.0.0.1 only).
import hashlib, json, os, sys, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 7778
KEY = open(os.path.join(HERE, "bridge-key.txt"), encoding="utf-8").read().strip()
VERSION = hashlib.sha256(open(os.path.abspath(__file__), "rb").read()).hexdigest()[:12]
LOGDIR = os.path.join(os.environ.get("LOCALAPPDATA") or HERE, "OG-MT5-BRIDGE")
os.makedirs(LOGDIR, exist_ok=True)
LOG = os.path.join(LOGDIR, "bridge.log")


def log(m):
    try:
        if os.path.exists(LOG) and os.path.getsize(LOG) > 2000000:
            os.replace(LOG, LOG + ".old")
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%dT%H:%M:%S ") + str(m) + "\n")
    except Exception:
        pass


try:
    import MetaTrader5 as mt5
except ImportError:
    import subprocess
    log("installing the MetaTrader5 package")
    subprocess.run([sys.executable, "-m", "pip", "install", "--user", "--quiet", "--disable-pip-version-check", "MetaTrader5"],
                   check=False, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    import MetaTrader5 as mt5

LOCK = threading.Lock()
TF = {"1m": mt5.TIMEFRAME_M1, "5m": mt5.TIMEFRAME_M5, "15m": mt5.TIMEFRAME_M15, "1h": mt5.TIMEFRAME_H1,
      "4h": mt5.TIMEFRAME_H4, "1d": mt5.TIMEFRAME_D1}
state = {"offset": None, "offsetAt": 0, "quotes": 0, "started": time.time()}


def connect():
    if mt5.terminal_info() is not None:
        return True
    ok = mt5.initialize()
    if not ok:
        log("MT5 not reachable: %s" % (mt5.last_error(),))
    return bool(ok)


def offset():
    # The broker's clock minus UTC, in whole hours, from the newest tick of a market that trades all week.
    if state["offset"] is not None and time.time() - state["offsetAt"] < 600:
        return state["offset"]
    best = 0
    for s in ("BTCUSD", "ETHUSD", "XAUUSD", "EURUSD"):
        mt5.symbol_select(s, True)
        t = mt5.symbol_info_tick(s)
        if t is not None and t.time > best:
            best = t.time
    if best:
        state["offset"] = int(round((best - time.time()) / 3600.0)) * 3600
        state["offsetAt"] = time.time()
    return state["offset"] or 0


def tick(sym):
    if not mt5.symbol_select(sym, True):
        return None
    t = mt5.symbol_info_tick(sym)
    if t is None or not t.bid or not t.ask:
        return None
    state["quotes"] += 1
    return {"bid": float(t.bid), "ask": float(t.ask), "time": int(t.time_msc) - offset() * 1000}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, obj):
        b = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.headers.get("x-og-bridge") != KEY:
            return self.send(403, {"error": "key"})
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            with LOCK:
                if u.path == "/quit":
                    threading.Thread(target=self.server.shutdown, daemon=True).start()
                    return self.send(200, {"ok": True})
                if not connect():
                    return self.send(503, {"ok": False, "error": "MT5 not reachable", "v": VERSION})
                if u.path == "/health":
                    ti = mt5.terminal_info()
                    ai = mt5.account_info()
                    return self.send(200, {
                        "ok": True, "v": VERSION, "connected": bool(ti.connected), "tradeAllowed": bool(ti.trade_allowed),
                        "company": ti.company, "server": ai.server if ai else None, "build": ti.build,
                        "offset": offset(), "quotes": state["quotes"], "up": int(time.time() - state["started"])})
                if u.path == "/quote":
                    t = tick(q.get("s", ""))
                    return self.send(200 if t else 404, t or {"error": "no price"})
                if u.path == "/rates":
                    tf = TF.get(q.get("tf", "1m"))
                    n = max(1, min(5000, int(q.get("n", "500"))))
                    sym = q.get("s", "")
                    if tf is None or not mt5.symbol_select(sym, True):
                        return self.send(404, {"rates": []})
                    r = mt5.copy_rates_from_pos(sym, tf, 0, n)
                    off = offset()
                    rows = [] if r is None else [[(int(x["time"]) - off) * 1000, float(x["open"]), float(x["high"]),
                                                   float(x["low"]), float(x["close"]), int(x["tick_volume"]), int(x["spread"])]
                                                  for x in r]
                    return self.send(200, {"rates": rows})
                if u.path == "/symbols":
                    out = []
                    for s in mt5.symbols_get() or []:
                        out.append({"name": s.name, "path": s.path, "digits": s.digits, "contract": s.trade_contract_size,
                                    "mode": s.trade_mode, "desc": s.description})
                    return self.send(200, {"symbols": out})
            return self.send(404, {"error": "unknown"})
        except Exception as e:
            log("error %s: %s" % (u.path, e))
            return self.send(500, {"error": str(e)[:200]})


if __name__ == "__main__":
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", PORT), H)
    except OSError:
        sys.exit(0)  # one is already running
    log("bridge %s started (python %s)" % (VERSION, sys.version.split()[0]))
    srv.serve_forever()
    try:
        mt5.shutdown()
    except Exception:
        pass
    log("bridge stopped")
`;
