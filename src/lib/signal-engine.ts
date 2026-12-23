// OG SIGNAL ENGINE: the signals scanner, trade watch and learning running on the Boss's own PC (the Boss,
// 2026-12-09: "Move everything to do with signals on to that pc"). The PC runs the website's own scan and watch
// code in a loop and writes a heartbeat; while it's fresh the cloud's timed runs stand aside, and if the PC goes
// quiet the cloud picks up again by itself. Pure helpers; the server side is signal-engine.server.ts.

/** site_content: the PC engine's heartbeat. */
export const ENGINE_BEAT_KEY = "signals.engine";
/** site_content: the Boss's switch to stop the PC engine (the cloud takes over). */
export const ENGINE_STOP_KEY = "signals.engine.stop";
/** site_content: the paired engine's key (a hash only). */
export const ENGINE_AUTH_KEY = "signals.engine.auth";
/** site_content prefix: pairing requests (by the code's hash). */
export const ENGINE_LINK_PREFIX = "signals.engine.link.";

/** One paired PC's key (only its hash is kept). */
export type EngineKey = { hash: string; at: string; host?: string };
/** At most this many PCs stay paired; the oldest goes first. */
export const ENGINE_MAX_PCS = 4;

/** The paired PCs. Reads the old one-key row too, so a PC paired before this keeps its key. Pure. */
export function parseEngineKeys(raw: string | null): EngineKey[] {
  try {
    const j = JSON.parse(raw ?? "null") as { hash?: unknown; keys?: unknown } | null;
    const list = Array.isArray(j?.keys) ? j.keys : j?.hash ? [j] : [];
    return (list as EngineKey[]).filter((k) => typeof k?.hash === "string" && k.hash.length === 64);
  } catch {
    return [];
  }
}

/** Adds a PC's new key. It replaces only that PC's own old key, never another PC's (2026-12-22). Pure. */
export function withEngineKey(keys: EngineKey[], add: EngineKey): EngineKey[] {
  return [...keys.filter((k) => !add.host || k.host !== add.host), add].slice(-ENGINE_MAX_PCS);
}

/** A PC's name as it gives it, made safe to show. Pure. */
export const cleanHost = (v: unknown): string | undefined =>
  (typeof v === "string" ? v.replace(/[^\w.-]/g, "").slice(0, 40) : "") || undefined;
/** The cloud waits this long after the last heartbeat before it runs again. */
export const ENGINE_STALE_MS = 150_000;
/** A pairing code lasts this long. */
export const LINK_TTL_MS = 15 * 60_000;

export type EngineBeat = {
  at: string;
  host?: string;
  version?: string;
  paused?: boolean;
  /** For waking the PC (Wake-on-LAN) and showing where it is. */
  mac?: string;
  lanIp?: string;
  /** The last order it ran (EngineOrder id) and what happened. */
  cmdDone?: string;
  cmdNote?: string;
  /** A shutdown or restart the PC has scheduled (ISO time). */
  powerAt?: string;
  scan?: { at: string; ok: boolean; ms: number; note?: string };
  watch?: { at: string; ok: boolean; ms: number; note?: string };
  /** The learning data kept on the PC (stage 2): rows, file size, last copy from the cloud, last backup. */
  store?: { shadows: number; mb: number; syncedAt?: string | null; backupAt?: string | null };
  /** The PC check-up (pc-check.ts): MT5, graphics card, Python, memory. */
  pc?: import("./pc-check").PcCheck;
  /** Vantage prices from the PC's own MT5 (signal plan step 2). */
  mt5?: {
    ok: boolean;
    note: string;
    company?: string;
    server?: string | null;
    quotes?: number;
    at: string;
  };
  /** Practice markets (signal plan step 3): how many, rounds done, charts read, setups shadowed. */
  practice?: { markets: number; round: number; read: number; setups: number; at?: string };
  /** Step 5: market-sessions proven, held back and still learning (signals.records). */
  records?: { good: number; bad: number; learning: number; at: string };
  /** The free AI on the PC (local-ai.ts): ready or why not, and how long its test answer took. */
  ai?: { ok: boolean; note: string; model?: string; ms?: number; at: string };
  /** The Boss's graphics-card PC as an extra AI seat while it's on (gpu-seat.ts). */
  gpu?: { ok: boolean; note: string; host?: string; model?: string; ms?: number; at: string };
  /** Claude Code building CoDUB ideas sent from Telegram (codub-worker.ts). */
  codub?: { state: string; busy: string | null; last: { at: string; ok: boolean; note: string } | null };
  /** The last fix the PC made by itself (tools/signal-engine/self-fix.ts); the cloud tells the Boss once each. */
  fix?: { at: string; issue: string; action: string; ok: boolean; note?: string };
};

export function parseBeat(raw: unknown): EngineBeat | null {
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    return v && typeof v === "object" && typeof (v as EngineBeat).at === "string"
      ? (v as EngineBeat)
      : null;
  } catch {
    return null;
  }
}

/** Whether the PC engine is running the signals right now (fresh heartbeat, not paused). Pure. */
export function engineHolds(beat: EngineBeat | null, now = Date.now()): boolean {
  if (!beat || beat.paused) return false;
  const at = Date.parse(beat.at);
  return Number.isFinite(at) && now - at < ENGINE_STALE_MS && at - now < 60_000;
}

/** A pairing code like K7QM-29XD (no look-alike letters). Pure, given random bytes. */
export function linkCode(bytes: Uint8Array): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const s = Array.from(bytes.slice(0, 8), (b) => abc[b % abc.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

export const cleanLinkCode = (v: unknown): string | null => {
  const s = String(v ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4)}` : null;
};

/** The settings the PC engine needs from the website's server (names only; values never leave a secret store
 * except to the paired engine, once). */
export const ENGINE_ENV = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SIGNALS_BOT_TOKEN",
  "SIGNALS_CHANNEL_ID",
  "TELEGRAM_CREDENTIAL_KEY",
  "TELEGRAM_API_KEY",
  "OG_BOT_TOKEN",
  "METAAPI_TOKEN",
  "METAAPI_REGION",
  "METAAPI_ACCOUNT_ID",
  "OG_HUB_URL",
  "OG_HUB_SERVICE_KEY",
  "LOVABLE_API_KEY",
  "GEMINI_MODEL",
  "GEMINI_SEARCH_MODEL",
  "GEMINI_FREE_MODEL",
  "GEMINI_FREE_LITE_MODEL",
  "GROQ_ROUTER_MODEL",
  "OPENROUTER_FREE_MODEL",
  "POLLINATIONS_NO_KEY",
  "FREE_GROQ_API_KEY",
  "FREE_GROQ_API_KEY_2",
  "FREE_GEMINI_API_KEY_1",
  "FREE_GEMINI_API_KEY_2",
  "FREE_GEMINI_API_KEY_3",
  "FREE_OPENROUTER_API_KEY",
  "FREE_OPENROUTER_API_KEY_2",
  "FREE_POLLINATIONS_API_KEY",
  "FREE_POLLINATIONS_API_KEY_2",
  "PAID_GEMINI_F196",
] as const;

/* ── Orders for the PC (website, Telegram, the desktop app) ─────────────────── */

/** site_content: the latest order for the PC engine; it runs each id once. */
export const ENGINE_CMD_KEY = "signals.engine.cmd";
export const ENGINE_CMDS = ["shutdown", "restart", "cancel", "scan", "update"] as const;
export type EngineCmd = (typeof ENGINE_CMDS)[number];
export type EngineOrder = { id: string; cmd: EngineCmd; at: string; by?: string };
/** An order older than this is ignored (a PC that was off doesn't shut down on waking). */
export const ORDER_MAX_AGE_MS = 5 * 60_000;

export const isEngineCmd = (v: unknown): v is EngineCmd =>
  typeof v === "string" && (ENGINE_CMDS as readonly string[]).includes(v);

/** The order the PC should run now, if any. Pure. */
export function orderToRun(
  order: EngineOrder | null,
  lastDone: string | undefined,
  now = Date.now(),
): EngineOrder | null {
  if (!order || !isEngineCmd(order.cmd) || order.id === lastDone) return null;
  const at = Date.parse(order.at);
  return Number.isFinite(at) && now - at < ORDER_MAX_AGE_MS ? order : null;
}

/** Plain words for a state line (website, Telegram, desktop). Pure. */
export function engineSummary(
  beat: EngineBeat | null,
  stopped: boolean,
  paired: boolean,
  now = Date.now(),
): string {
  if (engineHolds(beat, now)) return `🟢 Running on your PC${beat?.host ? ` (${beat.host})` : ""}`;
  if (stopped) return "⏸️ Connection off: the cloud is running the signals";
  if (paired) return "🔴 PC not answering: the cloud is running the signals";
  return "☁️ No PC paired: the cloud is running the signals";
}
