// Connecting an OG SIGNAL BOT to a member's account from their dashboard (the Boss, 2026-12-04: "a universal
// zip file but inside terminal instead of calling for token, it calls for remote access to the token which
// lives on the users dashboard ... it always calls back to the user backend and when there is a successful
// connection then it binds"). Pure.
//
// The flow (like signing a TV in to an app):
//   1. The bot (no token yet) asks the server for a link: it gets a short code to show and a long secret to
//      keep. The server keeps only hashes, for LINK_TTL_MS.
//   2. The bot opens the member's dashboard (OG Signals → Bot) with the code; the member, signed in, presses
//      Connect. That marks the link approved by their account.
//   3. The bot, asking every few seconds with its secret, then gets its token once, saves it next to itself
//      and starts copying. The key binds to that PC and MT5 account on its first check-in, as before.
//   4. If the token ever stops working, the bot drops it and asks for a new link.

/** Where pending links live (site_content, server only), by the code's hash. */
export const LINK_PREFIX = "copier.link.";
/** How long a code can be connected. */
export const LINK_TTL_MS = 10 * 60_000;
/** How often the bot asks whether it has been connected. */
export const LINK_POLL_SECONDS = 3;
/** No 0/O or 1/I, so a code read off a screen can't be mistyped. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;

/** The OG Signals app, and the main site in OG Signals mode while that address isn't set up. */
export const SIGNALS_APP = "https://signals.ogbot.co.uk";
export const SIGNALS_APP_FALLBACK = "https://ogbot.co.uk";

export type LinkRow = {
  secretHash: string;
  /** The PC the bot runs on (its drive id) and its name, and the MT5 account logged in, if any. */
  stick: string;
  host: string | null;
  account: string | null;
  createdAt: string;
  expiresAt: string;
  approvedBy?: string;
  approvedAt?: string;
  /** Set when the bot has collected its token (the dashboard then shows "connected"). */
  deliveredAt?: string;
};

/** A code from random bytes: 8 letters/digits shown as ABCD-EFGH. Pure. */
export function codeFromBytes(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/** A code as typed or pasted (any case, spaces, dashes) in its one form, or null when it can't be one. */
export function normaliseCode(input: unknown): string | null {
  const raw = String(input ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (raw.length !== CODE_LENGTH) return null;
  for (const ch of raw) if (!CODE_ALPHABET.includes(ch)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/** The dashboard page the bot opens for a code. */
export function linkPageUrl(base: string, code: string): string {
  const fallback = base === SIGNALS_APP_FALLBACK;
  return `${base}/copier?${fallback ? "subapp=og-signals&" : ""}link=${encodeURIComponent(code)}`;
}

/** The stored row, or null when it isn't one. Pure. */
export function parseLinkRow(v: unknown): LinkRow | null {
  try {
    const r = (typeof v === "string" ? JSON.parse(v) : v) as Partial<LinkRow> | null;
    if (!r || typeof r.secretHash !== "string" || typeof r.expiresAt !== "string") return null;
    return {
      secretHash: r.secretHash,
      stick: String(r.stick ?? ""),
      host: r.host ? String(r.host) : null,
      account: r.account ? String(r.account) : null,
      createdAt: String(r.createdAt ?? ""),
      expiresAt: r.expiresAt,
      ...(r.approvedBy ? { approvedBy: String(r.approvedBy) } : {}),
      ...(r.approvedAt ? { approvedAt: String(r.approvedAt) } : {}),
      ...(r.deliveredAt ? { deliveredAt: String(r.deliveredAt) } : {}),
    };
  } catch {
    return null;
  }
}

export function linkExpired(row: LinkRow, now = Date.now()): boolean {
  return !(Date.parse(row.expiresAt) > now);
}

/** A short, safe label for something the bot sent (a PC name, an account number). Pure. */
export function cleanLabel(v: unknown, max = 60): string | null {
  const s = String(v ?? "")
    .replace(/[^\w .@+-]/g, "")
    .trim()
    .slice(0, max);
  return s || null;
}

/* ── connect code: the member's own code from the website, typed into the bot (the Boss, 2026-12-06) ──
 * The other way round from the link flow above: a signed-in member reads a short code on the OG Signals
 * app (header, store card, menu) and types it into the bot's window on first run. The bot sends it to
 * /api/public/copier-connect and gets its token, bound to that PC and MT5 account. The member's key still
 * decides access, expiry and the one-PC-one-account lock, so the code only ever connects that member's
 * own bot. Server-only rows (members can't read site_content): copier.connect.<sha(code)> maps a code to
 * its account; copier.mycode.<userId> remembers the member's current code so the site can show it.
 */

/** Where a connect code's account mapping lives (keyed by the code's hash). */
export const CONNECT_PREFIX = "copier.connect.";
/** Where a member's current connect code is remembered (keyed by their user id), so the site can show it. */
export const MYCODE_PREFIX = "copier.mycode.";
/** How long a connect code is good for before the site shows a fresh one. */
export const CONNECT_TTL_MS = 2 * 60 * 60_000;

export type ConnectCodeRow = {
  userId: string;
  createdAt: string;
  expiresAt: string;
  /** Set once a bot has used it (single use). */
  redeemedAt?: string;
};

export type MyCodeRow = { code: string; createdAt: string; expiresAt: string; redeemedAt?: string };

/** The stored connect-code row, or null. Pure. */
export function parseConnectRow(v: unknown): ConnectCodeRow | null {
  try {
    const r = (typeof v === "string" ? JSON.parse(v) : v) as Partial<ConnectCodeRow> | null;
    if (!r || typeof r.userId !== "string" || typeof r.expiresAt !== "string") return null;
    return {
      userId: r.userId,
      createdAt: String(r.createdAt ?? ""),
      expiresAt: r.expiresAt,
      ...(r.redeemedAt ? { redeemedAt: String(r.redeemedAt) } : {}),
    };
  } catch {
    return null;
  }
}

/** The stored "my current code" row, or null. Pure. */
export function parseMyCodeRow(v: unknown): MyCodeRow | null {
  try {
    const r = (typeof v === "string" ? JSON.parse(v) : v) as Partial<MyCodeRow> | null;
    if (!r || typeof r.code !== "string" || typeof r.expiresAt !== "string") return null;
    return {
      code: r.code,
      createdAt: String(r.createdAt ?? ""),
      expiresAt: r.expiresAt,
      ...(r.redeemedAt ? { redeemedAt: String(r.redeemedAt) } : {}),
    };
  } catch {
    return null;
  }
}

/** A code the member can still show to a bot (not expired, not already used). Pure. */
export function myCodeUsable(row: MyCodeRow | null, now = Date.now()): boolean {
  return !!row && !row.redeemedAt && Date.parse(row.expiresAt) > now;
}

/** The universal config.ini in the one zip: no token; the bot connects from the dashboard. Pure. */
export function universalConfig(feedUrl = "https://ogbot.co.uk/api/public/copy-feed"): string {
  return [
    "; OG SIGNAL BOT settings. Nothing to fill in: the first time it starts, it asks for your",
    "; copy bot code (shown on the OG Signals app: the header, the Store card, or the menu).",
    "; Type it in once and it connects to your account (kept in link.json, next to this file).",
    "[copier]",
    `feed_url = ${feedUrl}`,
    "token =",
    "lot = bot",
    "; Trades for real on the MT5 account that's logged in (log MT5 in to a demo",
    "; account to try it first). true: only shows what it would do.",
    "dry_run = false",
    "use_broker_stop = false",
    "poll_seconds = 3",
    "; Updates itself from ogbot.co.uk (every 30 minutes). false: stays on this version.",
    "auto_update = true",
    "max_late_minutes = 10",
    "max_open = 6",
    "markets = XAUUSD,BTCUSD",
    "; Found by themselves when your broker adds a suffix (e.g. XAUUSD+).",
    "symbol_XAUUSD = XAUUSD",
    "symbol_BTCUSD = BTCUSD",
    "mt5_path =",
    "mt5_portable = false",
    "",
  ].join("\r\n");
}

/** A Windows shortcut that opens the OG Signals app (through the server, which picks the live address). */
export function appShortcut(url = "https://ogbot.co.uk/api/public/copier-app"): string {
  return ["[InternetShortcut]", `URL=${url}`, ""].join("\r\n");
}
