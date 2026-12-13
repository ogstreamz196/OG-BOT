// Per-user copier keys (the Boss, 2026-11-13: give the copier to several
// people, each with their own key and an expiry he manages remotely). Each key
// is one site_content row, "copy.key.<sha256 of the token>" (service-only, no
// migration), so the token itself is never stored. A key binds, on first use,
// to one USB stick and one MT5 account; only the Boss can reset that. One
// copy runs at a time. Expired or revoked keys still get the feed, paused, so
// the copier closes what it has open but opens nothing new. Everything here
// is pure; the database side is copier-keys.server.ts.

export const KEY_ROW_PREFIX = "copy.key.";
/** A user's token starts with this (the Boss's own token doesn't). */
export const USER_TOKEN_PREFIX = "ogk_";
/** Another copy seen this recently means the key is already running elsewhere. */
export const RUNNING_WINDOW_MS = 45_000;
/** The row is rewritten at most this often just to note "still running". */
export const SEEN_EVERY_MS = 30_000;
export const MAX_KEY_DAYS = 3650;

export type CopierKey = {
  /** The first 10 characters of the token's hash: safe to show and put on buttons. */
  id: string;
  name: string;
  createdAt: string;
  expiresAt: string;
  revoked?: boolean;
  /** The USB stick it's locked to (set on first use). */
  stick?: string;
  /** The MT5 account number it's locked to (set on first use). */
  account?: string;
  /** The copy running now: a random id per start of the copier, and when it last checked in. */
  instance?: string;
  lastSeen?: string;
  /** The account's balance as last reported. */
  balance?: number;
  /**
   * Their ogbot.co.uk username (lower case), when the name the Boss gave is
   * one: signing in with it on the stick's app fetches this key.
   */
  user?: string;
  /** The ogbot account that signed in with it (set on the first sign-in). */
  userId?: string;
  /** Paused by the user themselves (website or Telegram): no new trades until they resume. */
  paused?: boolean;
  /**
   * The member's own copier settings (the Boss, 2026-11-22: members get the
   * Copy Trader B0T's controls, limited to the lot size and which pairs).
   * Unset: they follow the Boss's settings.
   */
  lotBand?: MemberBand;
  markets?: string[];
  /**
   * The member's own settings since 2026-12-06 (the Boss: "give them some settings"). New names, so a lot range
   * or pair choice saved before the 2026-11-28 on/off-only rule never comes back by itself. Unset: the Boss's.
   */
  lotSize?: MemberBand;
  pairs?: MemberPairs;
  maxOpen?: MemberMaxOpen;
  /** The member's pinned status message in the Copy Trader B0T, edited whenever what it says changes. */
  statusMsg?: { chat: number; id: number };
  /** What that message last said, in short (statusSignature), so it's only edited when something changed. */
  statusSig?: string;
  /** A pinned status card was offered once already (made by the sweep for bots running before it existed). */
  statusOffered?: boolean;
  /**
   * What the bot last said about the PC it runs on (the Boss's to-do, 2026-12-05: live bot health on the
   * Bot page): Algo Trading allowed in MT5, MT5 logged in, and its latest error in plain words.
   */
  health?: CopierHealth;
  /** The member's closed copied trades, newest first, as their bot reports them (the Results page). */
  trades?: CopiedTrade[];
  /** The days warning already pushed for this expiry ("<expiresAt>" at 3 days, "<expiresAt>:0" once run out). */
  daysWarned?: string;
  /**
   * "low" once the low-balance notification has been pushed for the current low spell; cleared when the
   * balance recovers above the warn level, so a later drop notifies again (balanceWarning).
   */
  balanceWarned?: string;
};

/**
 * One trade the member's own bot copied and closed. `net` is profit + swap + commission from MT5, so
 * the spread is already counted (a buy closes on the bid, a sell on the ask).
 */
export type CopiedTrade = {
  id: string;
  symbol: string;
  direction: "BUY" | "SELL";
  net: number;
  at: string;
};
/** How many closed trades a key keeps for its Results page (a display list, newest first). */
export const TRADES_KEPT = 300;

function cleanTrade(t: Record<string, unknown> | null | undefined): CopiedTrade | null {
  if (!t) return null;
  const id = String(t.id ?? "")
    .replace(/[^0-9]/g, "")
    .slice(0, 20);
  const symbol = String(t.symbol ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, "")
    .slice(0, 16);
  const net = Number(t.net);
  const at = String(t.at ?? "");
  if (!id || !symbol || !Number.isFinite(net) || !Number.isFinite(Date.parse(at))) return null;
  if (t.direction !== "BUY" && t.direction !== "SELL") return null;
  return { id, symbol, direction: t.direction, net: Math.round(net * 100) / 100, at };
}

/**
 * The bot's x-copy-closed header ("ticket|symbol|B|net|unix seconds;…"), cleaned, or undefined when
 * the bot didn't send one (older bots, or between its once-a-minute reports). Close times in the
 * future (MT5 reports its server's clock) are pulled back to now. Pure.
 */
export function parseClosedHeader(v: string | null, now: number): CopiedTrade[] | undefined {
  if (v == null) return undefined;
  const out: CopiedTrade[] = [];
  for (const part of v.slice(0, 2000).split(";").slice(0, 20)) {
    const [id, symbol, side, net, secs] = part.split("|");
    const ms = Number(secs) * 1000;
    if (!Number.isFinite(ms) || ms <= 0) continue;
    const t = cleanTrade({
      id,
      symbol,
      direction: side === "B" ? "BUY" : side === "S" ? "SELL" : "",
      net,
      at: new Date(Math.min(ms, now)).toISOString(),
    });
    if (t) out.push(t);
  }
  return out;
}

/** The stored trades with newly reported ones added (a ticket only once), newest first. Pure. */
export function mergeTrades(
  kept: CopiedTrade[] | undefined,
  reported: CopiedTrade[] | undefined,
): { trades: CopiedTrade[]; changed: boolean } {
  const list = kept ?? [];
  if (!reported?.length) return { trades: list, changed: false };
  const byId = new Map(list.map((t) => [t.id, t]));
  let changed = false;
  for (const t of reported) {
    const old = byId.get(t.id);
    if (!old || old.net !== t.net) {
      byId.set(t.id, t);
      changed = true;
    }
  }
  if (!changed) return { trades: list, changed };
  const trades = [...byId.values()]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, TRADES_KEPT);
  return { trades, changed };
}

/** autoUpdate: the bot updates itself (x-copy-updates, builds from 2026-12-06; "0" when switched off in config.ini). */
export type CopierHealth = {
  tradeAllowed?: boolean;
  loggedIn?: boolean;
  error?: string;
  autoUpdate?: boolean;
};

/** A health report from headers or storage, cleaned; undefined when it says nothing. Pure. */
export function cleanHealth(
  h:
    | { tradeAllowed?: unknown; loggedIn?: unknown; error?: unknown; autoUpdate?: unknown }
    | null
    | undefined,
): CopierHealth | undefined {
  if (!h) return undefined;
  const out: CopierHealth = {};
  if (typeof h.tradeAllowed === "boolean") out.tradeAllowed = h.tradeAllowed;
  if (typeof h.loggedIn === "boolean") out.loggedIn = h.loggedIn;
  if (typeof h.autoUpdate === "boolean") out.autoUpdate = h.autoUpdate;
  const e = clean(h.error, 160);
  if (e) out.error = e;
  return Object.keys(out).length ? out : undefined;
}

const sameHealth = (a?: CopierHealth, b?: CopierHealth) =>
  (a?.tradeAllowed ?? null) === (b?.tradeAllowed ?? null) &&
  (a?.loggedIn ?? null) === (b?.loggedIn ?? null) &&
  (a?.error ?? "") === (b?.error ?? "");

export const MEMBER_BANDS = ["small", "medium", "large"] as const;
export type MemberBand = (typeof MEMBER_BANDS)[number];
export const MEMBER_MARKETS = ["XAUUSD", "BTCUSD"] as const;
/** all: every market OG B0T trades (the default). core: gold and bitcoin only. */
export const MEMBER_PAIRS = ["all", "core"] as const;
export type MemberPairs = (typeof MEMBER_PAIRS)[number];
export const MEMBER_MAX_OPEN = [3, 6, 10] as const;
export type MemberMaxOpen = (typeof MEMBER_MAX_OPEN)[number];

/** The ogbot username a name stands for, or "" when it isn't shaped like one. Pure. */
export function userHandle(name: string): string {
  const h = String(name ?? "")
    .trim()
    .toLowerCase();
  return /^[a-z0-9._-]{3,40}$/.test(h) ? h : "";
}

/**
 * The key an ogbot account may fetch by signing in: the one already tied to
 * that account, else one the Boss added under that username and nobody has
 * claimed yet. Pure.
 */
export function keyForLogin<T extends { key: CopierKey }>(
  keys: T[],
  handle: string,
  userId: string,
): T | null {
  const h = userHandle(handle);
  return (
    pickUserKey(keys, userId) ??
    (h ? keys.find((s) => !s.key.userId && s.key.user === h) : undefined) ??
    null
  );
}

/**
 * A member's key when their account has more than one (a store purchase and a free claim can each make
 * one): the one switched on, then the one their bot last checked in with, then the longest. Pure.
 */
export function pickUserKey<T extends { key: CopierKey }>(keys: T[], userId: string): T | null {
  const mine = keys.filter((s) => s.key.userId === userId);
  if (mine.length < 2) return mine[0] ?? null;
  const seen = (k: CopierKey) => (k.lastSeen ? Date.parse(k.lastSeen) : 0);
  return mine
    .slice()
    .sort(
      (a, b) =>
        Number(!!a.key.revoked) - Number(!!b.key.revoked) ||
        seen(b.key) - seen(a.key) ||
        Date.parse(b.key.expiresAt) - Date.parse(a.key.expiresAt),
    )[0];
}

export const keyRow = (hash: string) => `${KEY_ROW_PREFIX}${hash}`;
export const keyId = (hash: string) => hash.slice(0, 10);

const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[^\x20-\x7e]/g, "")
    .trim()
    .slice(0, max);

function statusRef(v: unknown): { chat: number; id: number } | null {
  const o = v as { chat?: unknown; id?: unknown } | null;
  const chat = Number(o?.chat);
  const id = Number(o?.id);
  return Number.isSafeInteger(chat) && chat !== 0 && Number.isSafeInteger(id) && id > 0
    ? { chat, id }
    : null;
}

/** A stored key from its row value, or null when it isn't one. Pure. */
export function parseKey(value: string | null | undefined): CopierKey | null {
  if (!value) return null;
  try {
    const t = JSON.parse(value) as Record<string, unknown>;
    const id = clean(t.id, 10);
    const expiresAt = String(t.expiresAt ?? "");
    if (!/^[0-9a-f]{10}$/.test(id) || !Number.isFinite(Date.parse(expiresAt))) return null;
    const balance = Number(t.balance);
    return {
      id,
      name: clean(t.name, 40) || "User",
      createdAt: String(t.createdAt ?? expiresAt),
      expiresAt,
      ...(t.revoked === true ? { revoked: true } : {}),
      ...(clean(t.stick, 80) ? { stick: clean(t.stick, 80) } : {}),
      ...(clean(t.account, 20) ? { account: clean(t.account, 20) } : {}),
      ...(clean(t.instance, 40) ? { instance: clean(t.instance, 40) } : {}),
      ...(Number.isFinite(Date.parse(String(t.lastSeen ?? "")))
        ? { lastSeen: String(t.lastSeen) }
        : {}),
      ...(t.balance != null && Number.isFinite(balance) ? { balance } : {}),
      ...(userHandle(String(t.user ?? "")) ? { user: userHandle(String(t.user)) } : {}),
      ...(/^[0-9a-f-]{36}$/i.test(String(t.userId ?? "")) ? { userId: String(t.userId) } : {}),
      ...(t.paused === true ? { paused: true } : {}),
      ...((MEMBER_BANDS as readonly string[]).includes(String(t.lotBand))
        ? { lotBand: t.lotBand as MemberBand }
        : {}),
      ...(Array.isArray(t.markets)
        ? {
            markets: (MEMBER_MARKETS as readonly string[]).filter((m) =>
              (t.markets as unknown[]).includes(m),
            ),
          }
        : {}),
      ...((MEMBER_BANDS as readonly string[]).includes(String(t.lotSize))
        ? { lotSize: t.lotSize as MemberBand }
        : {}),
      ...((MEMBER_PAIRS as readonly string[]).includes(String(t.pairs))
        ? { pairs: t.pairs as MemberPairs }
        : {}),
      ...((MEMBER_MAX_OPEN as readonly number[]).includes(Number(t.maxOpen))
        ? { maxOpen: Number(t.maxOpen) as MemberMaxOpen }
        : {}),
      ...(statusRef(t.statusMsg) ? { statusMsg: statusRef(t.statusMsg)! } : {}),
      ...(typeof t.statusSig === "string" && t.statusSig.length <= 200
        ? { statusSig: t.statusSig }
        : {}),
      ...(t.statusOffered === true ? { statusOffered: true } : {}),
      ...(cleanHealth(t.health as CopierHealth | undefined)
        ? { health: cleanHealth(t.health as CopierHealth) }
        : {}),
      ...(typeof t.daysWarned === "string" && t.daysWarned.length <= 40
        ? { daysWarned: t.daysWarned }
        : {}),
      ...(typeof t.balanceWarned === "string" && t.balanceWarned.length <= 10
        ? { balanceWarned: t.balanceWarned }
        : {}),
      ...(Array.isArray(t.trades)
        ? {
            trades: (t.trades as Record<string, unknown>[])
              .map(cleanTrade)
              .filter((x): x is CopiedTrade => !!x)
              .slice(0, TRADES_KEPT),
          }
        : {}),
    };
  } catch {
    return null;
  }
}

/** A new key for a user, valid `days` from now. Pure. */
export function newKey(hash: string, name: string, days: number, now: number): CopierKey {
  const d = Math.min(MAX_KEY_DAYS, Math.max(1, Math.round(days)));
  return {
    id: keyId(hash),
    name: clean(name, 40) || "User",
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + d * 86_400_000).toISOString(),
    ...(userHandle(name) ? { user: userHandle(name) } : {}),
  };
}

/** Whole days left (0 once expired). Pure. */
export function daysLeft(k: CopierKey, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(k.expiresAt) - now) / 86_400_000));
}
export const isExpired = (k: CopierKey, now: number) => Date.parse(k.expiresAt) <= now;
/** A copy of it checked in within the running window. Pure. */
export const isRunning = (k: CopierKey, now: number) =>
  !!k.lastSeen && now - Date.parse(k.lastSeen) < RUNNING_WINDOW_MS;

/** What the copier says about itself on each check (headers). */
export type CopierHello = {
  stick: string;
  account: string;
  instance: string;
  balance?: number | null;
  /** Bots from 2026-12-05 on also report their PC's health (older ones send nothing). */
  health?: CopierHealth;
  /** Bots from the Results page on report their closed trades about once a minute. */
  trades?: CopiedTrade[];
};

/** The copier's headers, cleaned. Pure. */
export function helloFrom(
  h: { get(name: string): string | null },
  now: number = Date.now(),
): CopierHello {
  const trades = parseClosedHeader(h.get("x-copy-closed"), now);
  const b = Number(h.get("x-copy-balance"));
  return {
    stick: clean(h.get("x-copy-stick"), 80),
    account: clean(h.get("x-copy-account"), 20).replace(/[^0-9]/g, ""),
    instance: clean(h.get("x-copy-instance"), 40),
    balance: h.get("x-copy-balance") != null && Number.isFinite(b) && b >= 0 ? b : null,
    health: cleanHealth({
      tradeAllowed: flag(h.get("x-copy-trade-allowed")),
      loggedIn: flag(h.get("x-copy-logged-in")),
      error: h.get("x-copy-error"),
      autoUpdate: flag(h.get("x-copy-updates")),
    }),
    ...(trades ? { trades } : {}),
  };
}

const flag = (v: string | null) => (v === "1" ? true : v === "0" ? false : undefined);

/**
 * refused: nothing is served (the wrong stick or account, a second copy, or a
 * copier too old to say which stick it's on). limited: the feed is served
 * paused, so open trades are still closed but nothing new opens.
 */
export type Access =
  | { status: "ok"; key: CopierKey; save: boolean }
  | { status: "limited"; reason: "expired" | "revoked"; key: CopierKey; save: boolean }
  | {
      status: "refused";
      reason: "update_needed" | "wrong_stick" | "wrong_account" | "running_elsewhere";
    };

/**
 * Whether this check from a copier is let in, and the key as it should be
 * stored afterwards (bound on first use, marked as running). Pure.
 */
export function checkAccess(k: CopierKey, hello: CopierHello, now: number): Access {
  if (!hello.stick || !hello.account || !hello.instance)
    return { status: "refused", reason: "update_needed" };
  if (k.stick && k.stick !== hello.stick) return { status: "refused", reason: "wrong_stick" };
  if (k.account && k.account !== hello.account)
    return { status: "refused", reason: "wrong_account" };
  if (k.instance && k.instance !== hello.instance && isRunning(k, now))
    return { status: "refused", reason: "running_elsewhere" };
  const bound = !k.stick || !k.account;
  const moved = k.instance !== hello.instance;
  const stale = !k.lastSeen || now - Date.parse(k.lastSeen) >= SEEN_EVERY_MS;
  const key: CopierKey = {
    ...k,
    stick: hello.stick,
    account: hello.account,
    instance: hello.instance,
    lastSeen: bound || moved || stale ? new Date(now).toISOString() : k.lastSeen,
    ...(hello.balance != null ? { balance: Math.round(hello.balance * 100) / 100 } : {}),
  };
  // A bot that reports its health keeps it current (an old bot sends none, so nothing changes).
  const sick =
    hello.health !== undefined || "health" in hello ? !sameHealth(k.health, hello.health) : false;
  if ("health" in hello) {
    if (hello.health) key.health = hello.health;
    else delete key.health;
  }
  const merged = mergeTrades(k.trades, hello.trades);
  if (merged.changed) key.trades = merged.trades;
  const save = bound || moved || stale || sick || merged.changed;
  if (k.revoked) return { status: "limited", reason: "revoked", key, save };
  if (isExpired(k, now)) return { status: "limited", reason: "expired", key, save };
  return { status: "ok", key, save };
}

/** What the copier is told when it's refused or limited, in plain words. */
export const ACCESS_MESSAGE: Record<string, string> = {
  update_needed: "This copier is out of date. Get the latest version.",
  wrong_stick: "This key is locked to a different USB stick.",
  wrong_account: "This key is locked to a different MT5 account.",
  running_elsewhere: "This key is already running on another PC. Stop that one first.",
  paused: "You've paused your copier. Open trades are still managed; nothing new opens.",
  expired: "Your access has run out. Open trades are still managed; nothing new opens.",
  revoked: "Your access is switched off. Open trades are still managed; nothing new opens.",
};

/* ── the Boss's changes ─────────────────────────────────────────────────── */

/** More days: from the expiry when it's still running, from now once expired. Pure. */
export function extendKey(k: CopierKey, days: number, now: number): CopierKey {
  const from = Math.max(now, Date.parse(k.expiresAt));
  const cap = now + MAX_KEY_DAYS * 86_400_000;
  return { ...k, expiresAt: new Date(Math.min(cap, from + days * 86_400_000)).toISOString() };
}
/** Set an exact expiry (the Boss editing it like PRO/Vault); switches the key back on. Clamped to the
 *  cap and at least a minute ahead. Pure. */
export function setKeyExpiry(k: CopierKey, at: number, now: number): CopierKey {
  const cap = now + MAX_KEY_DAYS * 86_400_000;
  const when = Math.min(cap, Math.max(now + 60_000, at));
  const { revoked: _revoked, ...rest } = k;
  return { ...rest, expiresAt: new Date(when).toISOString() };
}

export const revokeKey = (k: CopierKey): CopierKey => ({ ...k, revoked: true });
export function restoreKey(k: CopierKey): CopierKey {
  const { revoked: _revoked, ...rest } = k;
  return rest;
}
/** Clears the stick and account lock, so the next first use binds again. Pure. */
export function resetLock(k: CopierKey): CopierKey {
  const { stick: _s, account: _a, instance: _i, lastSeen: _l, ...rest } = k;
  return rest;
}

/* ── the Boss's card in the Copy Trader B0T ─────────────────────────────── */

export const USERS_BUTTON = "👥 Copier users";
type Button = { text: string; callback_data?: string; url?: string };
export type KeysPanel = { text: string; reply_markup: { inline_keyboard: Button[][] } };

const state = (k: CopierKey, now: number) =>
  k.revoked
    ? "⛔ switched off"
    : isExpired(k, now)
      ? "⌛ expired"
      : `✅ ${daysLeft(k, now)} day${daysLeft(k, now) === 1 ? "" : "s"} left`;
const seen = (k: CopierKey, now: number) =>
  isRunning(k, now) ? "🟢 running now" : k.lastSeen ? "⚪️ not running" : "⚪️ never used";

/** The list of users. Pure. */
export function usersPanel(keys: CopierKey[], now: number, note?: string): KeysPanel {
  const sorted = [...keys].sort((a, b) => a.name.localeCompare(b.name));
  return {
    text: [
      ...(note ? [note, ""] : []),
      "👥 COPIER USERS",
      sorted.length
        ? "Each has their own key, locked to one USB stick and one MT5 account."
        : "Nobody yet.",
      "",
      ...sorted.map((k, i) => `${i + 1}. ${k.name}: ${state(k, now)} · ${seen(k, now)}`),
      ...(sorted.length ? [""] : []),
      "To add someone, send:  /adduser Name 30",
      "(the number is how many days of access; use their ogbot username as the name so they can sign in on the stick)",
    ].join("\n"),
    reply_markup: {
      inline_keyboard: [
        ...sorted.map((k) => [{ text: `👤 ${k.name}`, callback_data: `ck:u:${k.id}` }]),
        [{ text: "🔄 Refresh", callback_data: "ck:list" }],
      ],
    },
  };
}

/** One user's card. `confirmRemove` shows the second tap of removing. Pure. */
export function userPanel(
  k: CopierKey,
  now: number,
  note?: string,
  confirmRemove = false,
): KeysPanel {
  const until = new Date(k.expiresAt).toISOString().slice(0, 10);
  return {
    text: [
      ...(note ? [note, ""] : []),
      `👤 ${k.name}`,
      `${state(k, now)} (until ${until})`,
      seen(k, now),
      k.stick ? "🔒 Locked to a USB stick" : "🔓 No stick yet (locks on first use)",
      k.account ? `🔒 MT5 account ${k.account}` : "🔓 No MT5 account yet (locks on first use)",
      ...(k.paused ? ["⏸ Paused by the user"] : []),
      k.userId
        ? "🔑 Signs in with their ogbot login"
        : k.user
          ? `🔑 Can sign in on the stick as "${k.user}" (their ogbot username)`
          : "🔑 Key only (to let them sign in, add them by their ogbot username)",
      ...(k.balance != null ? [`💰 Balance last seen: ${k.balance.toFixed(2)}`] : []),
    ].join("\n"),
    reply_markup: {
      inline_keyboard: confirmRemove
        ? [
            [{ text: "🗑 Yes, remove for good", callback_data: `ck:dy:${k.id}` }],
            [{ text: "↩️ Keep", callback_data: `ck:u:${k.id}` }],
          ]
        : [
            [
              { text: "➕ 7 days", callback_data: `ck:x:${k.id}:7` },
              { text: "➕ 30 days", callback_data: `ck:x:${k.id}:30` },
              { text: "➕ 90 days", callback_data: `ck:x:${k.id}:90` },
            ],
            [
              k.revoked
                ? { text: "✅ Switch back on", callback_data: `ck:on:${k.id}` }
                : { text: "⛔ Switch off", callback_data: `ck:off:${k.id}` },
            ],
            [{ text: "🔓 Reset stick and account lock", callback_data: `ck:rl:${k.id}` }],
            [{ text: "🔑 New key (the old one stops)", callback_data: `ck:nk:${k.id}` }],
            [{ text: "🗑 Remove", callback_data: `ck:dl:${k.id}` }],
            [{ text: "⬅️ All users", callback_data: "ck:list" }],
          ],
    },
  };
}

/** The message that shows a new key, once. Pure. */
export function tokenMessage(name: string, token: string): string {
  return [
    `🔑 Key for ${name} (shown once, so save it now):`,
    "",
    token,
    "",
    "It goes in their copier as the token. It locks to their USB stick and MT5 account the first time it runs.",
  ].join("\n");
}

/** A tap on the users cards, as what to do. Pure. */
export type KeyTap =
  | { do: "list" }
  | { do: "show" | "off" | "on" | "reset" | "newkey" | "askRemove" | "remove"; id: string }
  | { do: "extend"; id: string; days: number }
  | null;
export function parseKeyTap(data: string): KeyTap {
  const [p, kind, id, val] = data.split(":");
  if (p !== "ck") return null;
  if (kind === "list") return { do: "list" };
  if (!/^[0-9a-f]{10}$/.test(id ?? "")) return null;
  const map: Record<string, "show" | "off" | "on" | "reset" | "newkey" | "askRemove" | "remove"> = {
    u: "show",
    off: "off",
    on: "on",
    rl: "reset",
    nk: "newkey",
    dl: "askRemove",
    dy: "remove",
  };
  if (kind === "x") {
    const days = Number(val);
    return [7, 30, 90].includes(days) ? { do: "extend", id, days } : null;
  }
  return map[kind] ? { do: map[kind], id } : null;
}

/** "/users", the button, or "/adduser Name 30". Pure. */
export function parseKeyCommand(
  text: string,
): { cmd: "users" } | { cmd: "add"; name: string; days: number } | { cmd: "badadd" } | null {
  const t = text.trim();
  if (t === USERS_BUTTON || /^\/users(?:@\w+)?$/i.test(t)) return { cmd: "users" };
  const m = /^\/adduser(?:@\w+)?(?:\s+(.*))?$/i.exec(t);
  if (!m) return null;
  const parts = (m[1] ?? "").trim().split(/\s+/).filter(Boolean);
  const days = Number(parts.at(-1));
  const name = clean(parts.slice(0, -1).join(" "), 40);
  if (!name || !Number.isInteger(days) || days < 1 || days > MAX_KEY_DAYS) return { cmd: "badadd" };
  return { cmd: "add", name, days };
}

/* ── the user's own view (website and Telegram) ─────────────────────────── */

/** What a user is shown about their own copier. No token, no stick serial. */
export type MyCopier = {
  name: string;
  state: "active" | "expired" | "off";
  daysLeft: number;
  expiresAt: string;
  running: boolean;
  paused: boolean;
  account: string | null;
  balance: number | null;
  lastSeen: string | null;
  /** Plain problems with the fix next to each, worst first (copierProblems). */
  problems: CopierProblem[];
  /** The member's own settings (unset: the bot's). */
  settings: { lotSize: MemberBand | null; pairs: MemberPairs; maxOpen: MemberMaxOpen | null };
  /** Whether the Copy Trader B0T keeps a pinned status message for them. */
  telegramStatus: boolean;
};

export type CopierProblem = {
  problem: string;
  fix: string;
  tone: "rose" | "amber";
  /** A Renew button goes with it (days running out or run out). */
  renew?: boolean;
};

/**
 * What's wrong with a member's bot right now, each with its fix (the Boss's to-do, 2026-12-05). Pure.
 * Health only counts while the bot is checking in (a stopped bot's last report is old news).
 */
export function copierProblems(k: CopierKey, now: number): CopierProblem[] {
  const out: CopierProblem[] = [];
  const running = isRunning(k, now);
  if (k.revoked)
    out.push({
      problem: "Your access is switched off.",
      fix: "Message the Boss in the Copy Trader B0T.",
      tone: "rose",
    });
  else if (isExpired(k, now))
    out.push({
      problem: "Your days have run out, so no new trades open.",
      fix: "Get more days in the Store.",
      tone: "rose",
      renew: true,
    });
  if (!k.lastSeen)
    out.push({
      problem: "The bot hasn't connected yet.",
      fix: "Download the OG SIGNAL BOT, start it on your PC, and press Connect when it opens this page.",
      tone: "amber",
    });
  else if (!running)
    out.push({
      problem: "The bot isn't checking in.",
      fix: "Open the OG SIGNAL BOT on your PC (or VPS) with MetaTrader 5 open, and leave it running.",
      tone: "rose",
    });
  if (running && k.health?.loggedIn === false)
    out.push({
      problem: "MetaTrader 5 isn't logged in to your account.",
      fix: "Open MT5 → File → Login to Trade Account, and sign in to your Vantage account.",
      tone: "rose",
    });
  if (running && k.health?.tradeAllowed === false)
    out.push({
      problem: "Algo Trading is off in MetaTrader 5, so the bot can't place trades.",
      fix: "Press the Algo Trading button in MT5's toolbar so it turns green.",
      tone: "rose",
    });
  if (running && k.health?.error)
    out.push({
      problem: `The bot says: ${k.health.error}`,
      fix: "It keeps trying by itself. If this stays, close the bot and start it again.",
      tone: "amber",
    });
  if (running && k.health?.autoUpdate === undefined)
    out.push({
      problem: "Your bot is an older version that can't update itself.",
      fix: "Download the OG SIGNAL BOT once more from the Bot page and start it. From then on it updates by itself.",
      tone: "amber",
    });
  if (!k.revoked && !isExpired(k, now) && daysLeft(k, now) <= 3)
    out.push({
      problem: `Only ${daysLeft(k, now)} day${daysLeft(k, now) === 1 ? "" : "s"} of access left.`,
      fix: "Renew now so copying doesn't stop.",
      tone: "amber",
      renew: true,
    });
  if (k.paused)
    out.push({
      problem: "You've turned copy off.",
      fix: "Turn Copy on to take new trades.",
      tone: "amber",
    });
  return out;
}

/**
 * The days warning to push now, or null: once at 3 days or fewer, once more when it runs out, never for a
 * switched-off key or the Boss's own. Pure.
 */
export function daysWarning(k: CopierKey, now: number): { days: number; mark: string } | null {
  if (k.revoked || !k.userId) return null;
  const days = isExpired(k, now) ? 0 : daysLeft(k, now);
  if (days > 3) return null;
  const mark = days === 0 ? `${k.expiresAt}:0` : k.expiresAt;
  return k.daysWarned === mark ? null : { days, mark };
}

/** The balance under which no bot opens a trade — mirrors the server's BALANCE_FLOOR (mt5-autotrade.server.ts). */
export const BALANCE_FLOOR = 20;
/** Warn the member a little before the floor, so they can top up before trading stops. */
export const BALANCE_WARN = 25;

/**
 * The low-balance notification to act on for a key, or null. "warn" once the reported balance first drops
 * under BALANCE_WARN (once per low spell); "clear" once it has recovered to BALANCE_WARN or more, so a later
 * drop warns again. A missing or non-positive balance never warns (the copier hasn't reported a real one).
 * Pure.
 */
export function balanceAlert(
  k: CopierKey,
): { action: "warn"; balance: number } | { action: "clear" } | null {
  if (k.revoked || !k.userId) return null;
  const bal = k.balance;
  if (bal == null || !Number.isFinite(bal) || bal <= 0) return null;
  if (bal < BALANCE_WARN)
    return k.balanceWarned === "low" ? null : { action: "warn", balance: bal };
  return k.balanceWarned ? { action: "clear" } : null;
}

export function myCopier(k: CopierKey, now: number): MyCopier {
  return {
    name: k.name,
    state: k.revoked ? "off" : isExpired(k, now) ? "expired" : "active",
    daysLeft: daysLeft(k, now),
    expiresAt: k.expiresAt,
    running: isRunning(k, now),
    paused: !!k.paused,
    account: k.account ?? null,
    balance: k.balance ?? null,
    lastSeen: k.lastSeen ?? null,
    problems: copierProblems(k, now),
    settings: { lotSize: k.lotSize ?? null, pairs: k.pairs ?? "all", maxOpen: k.maxOpen ?? null },
    telegramStatus: !!k.statusMsg,
  };
}

export function setPaused(k: CopierKey, paused: boolean): CopierKey {
  const { paused: _p, ...rest } = k;
  return paused ? { ...rest, paused: true } : rest;
}

/** The members' reply keyboard in the Copy Trader B0T. */
export const MY_BUTTON = "🖥 My PC copier";
/** The old label, still on some members' keyboards. */
const OLD_MY_BUTTON = "📟 My copier";
/** The Copy Trader B0T's extra member options (the Boss, 2026-12-06: "add some options here including site version"). */
export const SITE_BUTTON = "🌐 Site version";
export const RESULTS_BUTTON = "📊 Results";
export const ALERTS_BUTTON = "🔔 App alerts";
export const UNLINK_BUTTON = "🔓 Unlink Telegram";
// The controls a member uses most, straight on the keyboard (the Boss, 2026-12-11: controls on the main
// menu). Start/stop copy toggle their pause; Lot size opens the lot chooser; 📈 Copy trading still opens the
// full card with connection and balance.
export const START_BUTTON = "▶️ Start copy";
export const STOP_BUTTON = "⏸ Stop copy";
export const LOT_BUTTON = "📏 Lot size";
/** Whether a typed line is one of the member control buttons. Pure. */
export const isControlButton = (text: string) =>
  [START_BUTTON, STOP_BUTTON, LOT_BUTTON].includes(text.trim());
const CONTROL_ROW = [{ text: START_BUTTON }, { text: STOP_BUTTON }, { text: LOT_BUTTON }];
const OPTION_ROWS = [
  [{ text: SITE_BUTTON }, { text: RESULTS_BUTTON }],
  [{ text: ALERTS_BUTTON }, { text: UNLINK_BUTTON }],
];
export const MEMBER_KEYBOARD = {
  keyboard: [
    [{ text: "📈 Copy trading" }],
    CONTROL_ROW,
    [{ text: MY_BUTTON }, { text: "✋ Manual trade" }],
    ...OPTION_ROWS,
  ],
  is_persistent: true,
  resize_keyboard: true,
  input_field_placeholder: "Start or stop copying, set your lot, or tap 📈 Copy trading",
};
/** Members without a PC copier token: copy trading, the controls and the options. */
export const COPY_ONLY_KEYBOARD = {
  keyboard: [[{ text: "📈 Copy trading" }], CONTROL_ROW, ...OPTION_ROWS],
  is_persistent: true,
  resize_keyboard: true,
  input_field_placeholder: "Start or stop copying, set your lot, or tap 📈 Copy trading",
};

/**
 * The reply to one of the option buttons, or null when it isn't one. Pure. Links open the website (the
 * signals app), so the bot and the site stay one product.
 */
export function memberOptionReply(text: string): {
  text: string;
  reply_markup: { inline_keyboard: { text: string; url?: string; callback_data?: string }[][] };
} | null {
  const t = text.trim();
  const SIGNALS = "https://signals.ogbot.co.uk";
  if (t === SITE_BUTTON || /^\/site(?:@\w+)?$/i.test(t))
    return {
      text: "🌐 OG B0T Signals on the web: live signals, your bot, results and settings, on your phone or computer.",
      reply_markup: {
        inline_keyboard: [[{ text: "🌐 Open signals.ogbot.co.uk", url: `${SIGNALS}/signals` }]],
      },
    };
  if (t === RESULTS_BUTTON || /^\/results(?:@\w+)?$/i.test(t))
    return {
      text: "📊 Win rate, pips after the spread, best and worst markets, and your own copied trades.",
      reply_markup: { inline_keyboard: [[{ text: "📊 Open results", url: `${SIGNALS}/results` }]] },
    };
  if (t === ALERTS_BUTTON)
    return {
      text: "🔔 Get signals, take profits, stops and your own closes as phone notifications, even without Telegram. Open the Bot page and tap Turn on notifications.",
      reply_markup: {
        inline_keyboard: [[{ text: "🔔 Turn on app alerts", url: `${SIGNALS}/copier` }]],
      },
    };
  if (t === UNLINK_BUTTON || /^\/unlink(?:@\w+)?$/i.test(t))
    return {
      text: "🔓 Unlink Telegram? This Telegram stops being linked to your OG B0T account. Nothing else changes, and you can link this or another account any time from Settings on ogbot.co.uk.",
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Yes, unlink", callback_data: "mc:unlinkyes" }],
          [{ text: "⬅️ Keep it", callback_data: "mc:unlinkno" }],
        ],
      },
    };
  return null;
}

/** "/mycopier", "/copier" or the 📟 button in the Copy Trader B0T. Pure. */
export const isMyCommand = (text: string) =>
  text.trim() === MY_BUTTON ||
  text.trim() === OLD_MY_BUTTON ||
  /^\/(?:my)?copier(?:@\w+)?$/i.test(text.trim());

const BAND_LABEL: Record<MemberBand, string> = {
  small: "Small 0.01–0.05",
  medium: "Medium 0.05–0.15",
  large: "Large 0.1–0.5",
};
const PAIRS_LABEL: Record<MemberPairs, string> = {
  all: "Every market",
  core: "Gold & Bitcoin only",
};
const CORE_MARKETS = [...MEMBER_MARKETS] as string[];

/** The member's own settings in words, for the card and the website. Pure. */
export function memberSettingLines(k: Pick<CopierKey, "lotSize" | "pairs" | "maxOpen">): string[] {
  return [
    `📏 Lot size: ${k.lotSize ? BAND_LABEL[k.lotSize] : "Auto (the bot's lot)"}`,
    `🧭 Pairs: ${PAIRS_LABEL[k.pairs ?? "all"]}`,
    `📚 Most trades open: ${k.maxOpen ?? "the bot's"}`,
  ];
}

/**
 * The copy settings a member's copier gets: the Boss's settings with the member's own copy switch (never the
 * Boss's), and since 2026-12-06 their own lot size, pairs and most trades open (the Boss: "give them some
 * settings"). Every lot is still capped so one stop risks 2% of their balance at most. A lot range or pair
 * choice saved under the old names (lotBand, markets) is ignored. Pure.
 */
export function memberSettings<
  S extends { paused?: boolean; lotBand?: string; markets?: string[]; maxOpen?: number },
>(shared: S, k: Pick<CopierKey, "lotSize" | "pairs" | "maxOpen"> | null): S {
  if (!k) return shared;
  return {
    ...shared,
    // The Boss's copy switch is the master (the Boss, 2026-12-08: "If I dont copy no1 does"): off for him
    // is off for every member; on lets each member's own switch decide (the feed adds theirs).
    paused: !!shared.paused,
    ...(k.lotSize ? { lotBand: k.lotSize } : {}),
    ...(k.pairs === "core" ? { markets: CORE_MARKETS.slice() } : {}),
    ...(k.maxOpen ? { maxOpen: k.maxOpen } : {}),
  };
}

/** Whether the member's bot should copy every market the feed carries (pairs "all", the default). Pure. */
export const copiesEveryMarket = (k: Pick<CopierKey, "pairs"> | null) => !k || k.pairs !== "core";

const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)} days ago`;
};

/**
 * What the member's status card says, in short. Before "#": what matters (connected or not, MT5 logged in,
 * Algo Trading, an error, paused, access, days left, settings), checked at every check-in so the card
 * changes within seconds. After "#": the balance to the dollar and, while the bot runs, a 5-minute clock,
 * checked by the minute sweep (the Boss, 2026-12-06: "balance isnt updating"), so the balance and the
 * "Updated" time stay fresh without an edit every few seconds. Pure.
 */
export function statusSignature(k: CopierKey, now: number): string {
  const v = myCopier(k, now);
  const core = [
    v.state,
    v.running ? "run" : k.lastSeen ? "stop" : "new",
    v.paused ? "p" : "",
    k.health?.loggedIn === false ? "nolog" : "",
    k.health?.tradeAllowed === false ? "noalgo" : "",
    k.health?.error ? "err" : "",
    v.daysLeft <= 3 ? `d${v.daysLeft}` : "",
    k.account ?? "",
    k.lotSize ?? "",
    k.pairs ?? "",
    k.maxOpen ?? "",
  ].join("|");
  const fresh = [
    v.balance != null ? Math.round(v.balance) : "",
    v.running ? Math.floor(now / 300_000) : "",
  ].join("|");
  return `${core}#${fresh}`;
}

/** The part of a status signature checked at every check-in (statusSignature). Pure. */
export const statusCore = (sig: string | undefined) => String(sig ?? "").split("#")[0];

/** The user's own card in Telegram: a status that stays pinned, the copy switch and their settings. Pure. */
export function myPanel(k: CopierKey | null, now: number, note?: string): KeysPanel {
  if (!k)
    return {
      text: [
        ...(note ? [note, ""] : []),
        "🖥 MY PC COPIER",
        "There's no copier access on your account yet.",
        "Get the OG SIGNAL BOT on the Bot page at ogbot.co.uk (it's free for now).",
      ].join("\n"),
      reply_markup: {
        inline_keyboard: [
          [{ text: "🌐 Open the Bot page", url: "https://signals.ogbot.co.uk/copier" }],
        ],
      },
    };
  const v = myCopier(k, now);
  const access =
    v.state === "off"
      ? "⛔ Your access is switched off."
      : v.state === "expired"
        ? "⌛ Your access has run out."
        : `🗓 ${v.daysLeft} day${v.daysLeft === 1 ? "" : "s"} of access left (until ${v.expiresAt.slice(0, 10)})`;
  const connection = v.running
    ? "🟢 CONNECTED: your bot is running and checking in"
    : v.lastSeen
      ? `🔴 NOT CONNECTED: last check-in ${ago(v.lastSeen, now)}`
      : "⚪️ NOT CONNECTED YET: start the OG SIGNAL BOT on your PC";
  const problems = v.problems.filter((p) => !/turned copy off/.test(p.problem));
  return {
    text: [
      ...(note ? [note, ""] : []),
      "📟 MY OG SIGNAL BOT · STATUS",
      connection,
      ...(v.account ? [`🏦 MT5 account ${v.account}`] : []),
      ...(v.balance != null ? [`💰 Balance: ${v.balance.toFixed(2)}`] : []),
      access,
      v.paused
        ? "⏸ COPY: OFF · nothing new is copied"
        : "✅ COPY: ON · your bot copies every trade",
      "",
      ...memberSettingLines(k),
      ...(problems.length
        ? ["", "⚠️ TO FIX", ...problems.slice(0, 4).map((p) => `• ${p.problem} ${p.fix}`)]
        : v.running && !v.paused && v.state === "active"
          ? ["", "👍 All good. New trades copy by themselves."]
          : []),
      "",
      `🕒 Updated ${new Date(now).toISOString().slice(11, 16)} UTC. This message stays pinned and updates itself.`,
    ].join("\n"),
    reply_markup: {
      inline_keyboard: [
        ...(v.state === "active"
          ? [
              [
                v.paused
                  ? { text: "🤖 COPY: OFF · tap to start", callback_data: "ck:me:resume" }
                  : { text: "🤖 COPY: ON · tap to stop", callback_data: "ck:me:pause" },
              ],
            ]
          : []),
        [
          { text: "⚙️ Settings", callback_data: "ck:me:set" },
          { text: "🔄 Refresh", callback_data: "ck:me:refresh" },
        ],
        ...(problems.some((p) => p.renew)
          ? [[{ text: "🛒 Renew", url: "https://signals.ogbot.co.uk/copier" }]]
          : []),
      ],
    },
  };
}

/** The member's settings card (⚙️ on their status card). Pure. */
export function mySettingsPanel(k: CopierKey): KeysPanel {
  const tick = (on: boolean, label: string) => (on ? `✅ ${label}` : label);
  return {
    text: [
      "⚙️ MY BOT SETTINGS",
      ...memberSettingLines(k),
      "",
      "📏 Lot size: Auto takes the bot's own lot. Small, Medium and Large pick within that range, bigger the surer the signal. Every lot is capped so one stop risks at most 2% of your balance.",
      "🧭 Pairs: every market OG B0T trades, or gold and bitcoin only.",
      "📚 Most trades open: your bot opens nothing new while this many are open.",
    ].join("\n"),
    reply_markup: {
      inline_keyboard: [
        [
          { text: tick(!k.lotSize, "Auto"), callback_data: "ck:me:size:auto" },
          ...MEMBER_BANDS.map((b) => ({
            text: tick(k.lotSize === b, b[0].toUpperCase() + b.slice(1)),
            callback_data: `ck:me:size:${b}`,
          })),
        ],
        MEMBER_PAIRS.map((p) => ({
          text: tick((k.pairs ?? "all") === p, PAIRS_LABEL[p]),
          callback_data: `ck:me:pairs:${p}`,
        })),
        [
          ...MEMBER_MAX_OPEN.map((n) => ({
            text: tick(k.maxOpen === n, `${n} open`),
            callback_data: `ck:me:max:${n}`,
          })),
          { text: tick(!k.maxOpen, "Bot's"), callback_data: "ck:me:max:auto" },
        ],
        [{ text: "⬅️ Back to status", callback_data: "ck:me:refresh" }],
      ],
    },
  };
}

export type MySetting =
  { lotSize: MemberBand | null } | { pairs: MemberPairs } | { maxOpen: MemberMaxOpen | null };

export type MyTap = "pause" | "resume" | "refresh" | "settings" | MySetting;

export function parseMyTap(data: string): MyTap | null {
  const m = /^ck:me:(pause|resume|refresh)$/.exec(data);
  if (m) return m[1] as "pause" | "resume" | "refresh";
  if (data === "ck:me:set") return "settings";
  const size = /^ck:me:size:(auto|small|medium|large)$/.exec(data);
  if (size) return { lotSize: size[1] === "auto" ? null : (size[1] as MemberBand) };
  const pairs = /^ck:me:pairs:(all|core)$/.exec(data);
  if (pairs) return { pairs: pairs[1] as MemberPairs };
  const max = /^ck:me:max:(auto|3|6|10)$/.exec(data);
  if (max) return { maxOpen: max[1] === "auto" ? null : (Number(max[1]) as MemberMaxOpen) };
  // Cards from before 2026-11-28 had lot and pair buttons under other names: they just refresh.
  if (/^ck:me:(band|mk):/.test(data)) return "refresh";
  return null;
}

/** A member's setting applied to their key (Telegram or the website). Pure. */
export function applySettingTap(k: CopierKey, tap: MySetting): { key: CopierKey; toast: string } {
  const next: CopierKey = { ...k };
  let toast: string;
  if ("lotSize" in tap) {
    if (tap.lotSize) next.lotSize = tap.lotSize;
    else delete next.lotSize;
    toast = `📏 Lot size: ${tap.lotSize ? BAND_LABEL[tap.lotSize] : "Auto"}`;
  } else if ("pairs" in tap) {
    if (tap.pairs === "core") next.pairs = "core";
    else delete next.pairs;
    toast = `🧭 ${PAIRS_LABEL[tap.pairs]}`;
  } else {
    if (tap.maxOpen) next.maxOpen = tap.maxOpen;
    else delete next.maxOpen;
    toast = `📚 Most trades open: ${tap.maxOpen ?? "the bot's"}`;
  }
  return { key: next, toast };
}

/* ── OG SIGNAL BOT TOKEN (bought in the store) ──────────────────────────── */

/**
 * The store perk that sells a key (the Boss, 2026-11-21: "pair user accounts
 * to bot tokens they can buy to connect their scripts to their own devices …
 * integrate it as OG SIGNAL BOT TOKEN"). A store item with perk_slug
 * "signal_token" gives TOKEN_DEFAULT_DAYS days; "signal_token:90" gives 90.
 */
export const TOKEN_PERK = "signal_token";
export const TOKEN_DEFAULT_DAYS = 30;
/** The store item's slug: hidden in the phone apps (copy trading is website-only). */
export const TOKEN_ITEM_SLUG = "og-signal-bot-token";
export const TOKEN_PRODUCT_NAME = "OG SIGNAL BOT TOKEN";

/** The days a store perk sells, or null when it isn't the token perk. Pure. */
export function tokenPerkDays(perk: string | null | undefined): number | null {
  const m = /^signal_token(?::(\d{1,4}))?$/.exec(String(perk ?? "").trim());
  if (!m) return null;
  const days = m[1] ? Number(m[1]) : TOKEN_DEFAULT_DAYS;
  return days >= 1 && days <= MAX_KEY_DAYS ? days : null;
}

/** "30 days of OG SIGNAL BOT", for the store card's perk pill. Pure. */
export function tokenPerkLabel(perk: string | null | undefined): string | null {
  const days = tokenPerkDays(perk);
  return days == null ? null : `${days} days of OG SIGNAL BOT`;
}

/**
 * The key after a purchase: an existing key gets the days added (on top of
 * what's left, switched back on if it was off; its machine lock stays), or a
 * new one starts, tied to the buyer's account. Pure.
 */
export function boughtKey(
  existing: CopierKey | null,
  fresh: { hash: string; name: string; userId: string },
  days: number,
  now: number,
): CopierKey {
  if (existing) return extendKey(restoreKey(existing), days, now);
  return { ...newKey(fresh.hash, fresh.name, days, now), userId: fresh.userId };
}

/**
 * config.ini for a member's own copier, with their token filled in (shown on
 * their /copier page, never stored). The Boss's remote settings (copy.settings)
 * still win over these, like on every copier. Pure.
 */
export function memberConfig(
  token: string,
  feedUrl = "https://ogbot.co.uk/api/public/copy-feed",
): string {
  return [
    "; OG SIGNAL BOT: your copier's settings. Keep this file private: the token",
    "; is your access, and it works on one PC and one MT5 account at a time.",
    "[copier]",
    `feed_url = ${feedUrl}`,
    `token = ${token}`,
    "; The lot is set for you (the bot's lot, capped so one stop risks 2% of",
    "; your balance at most, 1% in high-frequency mode).",
    "lot = bot",
    "; Trades for real on the MT5 account that's logged in (log MT5 in to a demo",
    "; account to try it first). true: only shows what it would do.",
    "dry_run = false",
    "use_broker_stop = false",
    "poll_seconds = 3",
    "max_late_minutes = 10",
    "max_open = 6",
    "markets = XAUUSD,BTCUSD",
    "; Found by themselves when your broker adds a suffix (e.g. XAUUSD+).",
    "symbol_XAUUSD = XAUUSD",
    "symbol_BTCUSD = BTCUSD",
    "mt5_path =",
    "mt5_portable = false",
    "",
  ].join("\n");
}

/** Days left at or under which a free claim tops a token up again. */
export const FREE_RENEW_DAYS = 3;

/**
 * Whether an account may claim the OG SIGNAL BOT TOKEN while it's free (the
 * Boss, 2026-11-21: "set price to free for limited time"): no token yet, or
 * one about to run out (FREE_RENEW_DAYS or fewer left). Never one the Boss
 * switched off (or that was refunded). Pure.
 */
export function freeClaimAllowed(
  k: CopierKey | null,
  now: number,
): { ok: true } | { ok: false; reason: "off" | "has_time" } {
  if (!k) return { ok: true };
  if (k.revoked) return { ok: false, reason: "off" };
  return daysLeft(k, now) <= FREE_RENEW_DAYS ? { ok: true } : { ok: false, reason: "has_time" };
}

/** site_content row holding the OG SIGNAL BOT zip's download link (set in the Control Room). */
export const DOWNLOAD_URL_KEY = "copy.downloadUrl";

/** A download link worth showing (https, sane length), or null. Pure. */
export function cleanDownloadUrl(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (s.length > 500 || !/^https:\/\/[^\s"'<>]+$/i.test(s)) return null;
  return s;
}

/** The Boss's own key as he sees it: never switched off, never runs out (the Boss, 2026-12-04 and 2026-12-13). Pure. */
export function bossView(k: CopierKey): CopierKey {
  const { revoked: _off, ...rest } = k;
  return { ...rest, expiresAt: "2099-12-31T00:00:00.000Z" };
}
