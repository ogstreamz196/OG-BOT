// Remote files for a member's own OG SIGNAL BOT (the Boss, 2026-12-06: "remote desktop access to files and
// folders on the account where the bot is installed ... pull and push files between their mobile device and
// computer"). The member turns this on themselves (off by default) and everything is kept inside one folder
// on their own PC (the "base"): the bot never steps outside it and never runs anything it receives — it only
// lists, reads and writes files there. The dashboard sends commands to the member's own bot (through the
// bot's own authenticated feed), and file bytes move through short-lived signed storage links, never the DB.
//
// This module is the pure, shared part: the path jail (the one thing that keeps access inside the base) and
// the command/entry shapes. Tested hard in remote-fs.test.ts; the bot re-checks the resolved path too.

export const RFS_OPS = ["list", "get", "put", "mkdir", "delete", "rename"] as const;
export type RfsOp = (typeof RFS_OPS)[number];

export type RfsCommand = {
  /** Short id so the result can be matched up. */
  id: string;
  op: RfsOp;
  /** The target, relative to the base folder ("" is the base itself). */
  path: string;
  /** rename only: the new relative path. */
  to?: string;
  /** get/put only: the signed storage link the bot reads from (put) or writes to (get). */
  url?: string;
};

export type RfsEntry = {
  name: string;
  /** A folder. */
  dir: boolean;
  /** Bytes (files only). */
  size: number;
  /** Last modified, ISO. */
  at: string;
};

export type RfsListResult = { id: string; ok: true; op: "list"; path: string; entries: RfsEntry[] };
export type RfsOkResult = { id: string; ok: true; op: Exclude<RfsOp, "list"> };
export type RfsErrResult = { id: string; ok: false; error: string };
export type RfsResult = RfsListResult | RfsOkResult | RfsErrResult;

/** The biggest file that moves through a transfer link (both ways). */
export const RFS_MAX_BYTES = 50 * 1024 * 1024;

/**
 * Clean a client-supplied path into a safe RELATIVE path inside the base, or null when it can't be one.
 * This is the jail: it rejects absolute paths, Windows drive letters and UNC, any "." or ".." segment, and
 * control characters, then returns forward-slash segments joined (""/root allowed). The bot joins this onto
 * the base and re-checks the real path is still inside the base, so even a bug here can't escape. Pure.
 */
export function safeRel(input: unknown): string | null {
  if (typeof input !== "string") return null;
  if (input.length > 1024) return null;
  if (input.includes("\0")) return null;
  let s = input.trim().replace(/\\/g, "/");
  if (s === "" || s === "/" || s === ".") return "";
  // Absolute (/x), Windows drive (C:/…) or UNC (//host) are all refused.
  if (s.startsWith("/")) return null;
  if (/^[a-zA-Z]:/.test(s)) return null;
  const parts = s.split("/");
  const out: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue; // collapse // and ./
    if (part === "..") return null; // never climb out of the base
    // No control chars, and nothing that reaches a parent on any OS.
    if (/[\u0000-\u001f]/.test(part)) return null;
    if (part === "~") return null;
    out.push(part);
  }
  return out.join("/");
}

/** A name for a new file or folder (no separators, not a reserved dot name). Pure. */
export function safeName(input: unknown): string | null {
  const rel = safeRel(input);
  if (rel === null || rel === "" || rel.includes("/")) return null;
  return rel;
}

/** Validate one command from the queue before the bot runs it. Pure. Returns the command or null. */
export function parseCommand(v: unknown): RfsCommand | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const id = typeof c.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(c.id) ? c.id : null;
  const op = RFS_OPS.includes(c.op as RfsOp) ? (c.op as RfsOp) : null;
  if (!id || !op) return null;
  const path = safeRel(c.path);
  if (path === null) return null;
  const out: RfsCommand = { id, op, path };
  if (op === "rename") {
    const to = safeRel(c.to);
    if (to === null || to === "") return null;
    out.to = to;
  }
  if (op === "get" || op === "put") {
    if (typeof c.url !== "string" || !/^https:\/\//.test(c.url)) return null;
    out.url = c.url;
  }
  return out;
}

/** Validate a result the bot posts back before it's stored (remote-fs.server putResult). Pure. The bot is
 *  authenticated by its own token, but we still bound the shapes so a listing can't carry anything odd. */
export function parseResult(v: unknown): RfsResult | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const id = typeof r.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(r.id) ? r.id : null;
  if (!id) return null;
  if (r.ok === false) {
    const error = typeof r.error === "string" ? r.error.slice(0, 300) : "failed";
    return { id, ok: false, error };
  }
  if (r.ok !== true) return null;
  const op = RFS_OPS.includes(r.op as RfsOp) ? (r.op as RfsOp) : null;
  if (!op) return null;
  if (op === "list") {
    const path = safeRel(r.path);
    if (path === null) return null;
    const raw = Array.isArray(r.entries) ? r.entries : [];
    const entries: RfsEntry[] = [];
    for (const e of raw.slice(0, 2000)) {
      if (!e || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.slice(0, 260) : "";
      if (!name || name.includes("/") || name.includes("\\") || name.includes("\u0000")) continue;
      entries.push({
        name,
        dir: o.dir === true,
        size: typeof o.size === "number" && Number.isFinite(o.size) && o.size >= 0 ? o.size : 0,
        at: typeof o.at === "string" ? o.at.slice(0, 40) : "",
      });
    }
    return { id, ok: true, op: "list", path, entries };
  }
  return { id, ok: true, op: op as Exclude<RfsOp, "list"> };
}

/** The file-explorer view of an entries list: folders first, then files, each A→Z. Pure. */
export function sortedEntries(entries: RfsEntry[]): RfsEntry[] {
  return [...entries].sort((a, b) =>
    a.dir !== b.dir ? (a.dir ? -1 : 1) : a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}

/** A human size like "2.4 MB". Pure. */
export function prettySize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let n = bytes / 1024;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}
