// Remote files for a member's own OG SIGNAL BOT (the Boss, 2026-12-06: "remote desktop access to files and
// folders on the account where the bot is installed ... pull and push files between their mobile device and
// computer", and 2026-12-06: "file explorer should work on all drives on the computer the user is signed
// onto"). The member turns this on themselves (off by default). It's their own machine and their own
// account, so the explorer can reach every drive; the bot still only ever lists, reads and writes files and
// never runs anything it receives. The dashboard sends commands to the member's own bot (through the bot's
// own authenticated feed), and file bytes move through short-lived signed storage links, never the DB.
//
// This module is the pure, shared part: the command/entry shapes and the small validators that bound what
// crosses the wire. Paths are whole-machine here (an absolute path, or "" meaning "list the drives"), so the
// bot — not this file — decides what a path means on the member's own computer. Tested in remote-fs.test.ts.

export const RFS_OPS = ["list", "get", "put", "mkdir", "delete", "rename"] as const;
export type RfsOp = (typeof RFS_OPS)[number];

export type RfsCommand = {
  /** Short id so the result can be matched up. */
  id: string;
  op: RfsOp;
  /** The target: an absolute path on the member's PC, or "" for the top level (the list of drives). */
  path: string;
  /** mkdir only: the name of the new folder, inside `path`. */
  name?: string;
  /** rename only: the new absolute path. */
  to?: string;
  /** get/put only: the signed storage link the bot writes to (get) or reads from (put). */
  url?: string;
};

export type RfsEntry = {
  name: string;
  /** A folder (a drive counts as one). */
  dir: boolean;
  /** Bytes (files only). */
  size: number;
  /** Last modified, ISO. */
  at: string;
  /** The entry's own absolute path, so the browser can open or act on it without guessing the separator. */
  path: string;
};

export type RfsListResult = { id: string; ok: true; op: "list"; path: string; entries: RfsEntry[] };
export type RfsOkResult = { id: string; ok: true; op: Exclude<RfsOp, "list"> };
export type RfsErrResult = { id: string; ok: false; error: string };
export type RfsResult = RfsListResult | RfsOkResult | RfsErrResult;

/** The biggest file that moves through a transfer link (both ways). */
export const RFS_MAX_BYTES = 50 * 1024 * 1024;

/**
 * Clean a path from the client: an absolute path on the member's machine, or "" for the drive list. This
 * doesn't jail it to a base (the member browses their whole PC on purpose) — it only rejects control
 * characters and absurd lengths so nothing odd rides the wire. The bot works on the member's own computer.
 * Pure. Returns the trimmed path, "" for the top level, or null when it isn't usable.
 */
export function cleanPath(input: unknown): string | null {
  if (typeof input !== "string") return null;
  if (input.length > 4096) return null;
  if (/[\u0000-\u001f]/.test(input)) return null;
  const s = input.trim();
  if (s === "" || s === "/") return "";
  return s;
}

/** A name for a new file or folder: no path separators, drive colon, or reserved dot name. Pure. */
export function safeName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const s = input.trim();
  if (!s || s.length > 255) return null;
  if (s === "." || s === "..") return null;
  if (/[\u0000-\u001f/\\:]/.test(s)) return null;
  return s;
}

/** Validate one command from the queue before the bot runs it. Pure. Returns the command or null. */
export function parseCommand(v: unknown): RfsCommand | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const id = typeof c.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(c.id) ? c.id : null;
  const op = RFS_OPS.includes(c.op as RfsOp) ? (c.op as RfsOp) : null;
  if (!id || !op) return null;
  const path = cleanPath(c.path);
  if (path === null) return null;
  // Every op except listing needs a real target, not the drive list.
  if (op !== "list" && path === "") return null;
  const out: RfsCommand = { id, op, path };
  // mkdir and put name a child inside `path`; the bot joins it with the PC's own separator.
  if (op === "mkdir" || op === "put") {
    const name = safeName(c.name);
    if (!name) return null;
    out.name = name;
  }
  if (op === "rename") {
    const to = cleanPath(c.to);
    if (to === null || to === "") return null;
    out.to = to;
  }
  if (op === "get" || op === "put") {
    if (typeof c.url !== "string" || !/^https:\/\//.test(c.url)) return null;
    out.url = c.url;
  }
  return out;
}

/** Validate a result the bot posts back before it's stored (remote-fs.server putResult). Pure. */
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
    const path = cleanPath(r.path);
    if (path === null) return null;
    const raw = Array.isArray(r.entries) ? r.entries : [];
    const entries: RfsEntry[] = [];
    for (const e of raw.slice(0, 5000)) {
      if (!e || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.slice(0, 260) : "";
      const ep = cleanPath(o.path);
      if (!name || ep === null || ep === "") continue;
      entries.push({
        name,
        dir: o.dir === true,
        size: typeof o.size === "number" && Number.isFinite(o.size) && o.size >= 0 ? o.size : 0,
        at: typeof o.at === "string" ? o.at.slice(0, 40) : "",
        path: ep,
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

/** Split an absolute path into its parts for a breadcrumb, keeping each part's own absolute path. Pure.
 *  Handles Windows ("C:\\a\\b") and POSIX ("/a/b"); the first crumb is the drive or root. */
export function pathCrumbs(path: string): { label: string; path: string }[] {
  if (!path) return [];
  const win = /^[a-zA-Z]:/.test(path) || path.includes("\\");
  const sep = win ? "\\" : "/";
  const norm = win ? path.replace(/\//g, "\\") : path;
  const parts = norm.split(sep).filter(Boolean);
  const out: { label: string; path: string }[] = [];
  let acc = win ? "" : "";
  parts.forEach((part, i) => {
    if (i === 0) {
      // Drive ("C:") becomes "C:\\"; POSIX root keeps a leading slash.
      acc = win ? `${part}${sep}` : `${sep}${part}`;
      out.push({ label: win ? part : part, path: acc });
    } else {
      acc = acc.endsWith(sep) ? `${acc}${part}` : `${acc}${sep}${part}`;
      out.push({ label: part, path: acc });
    }
  });
  return out;
}
