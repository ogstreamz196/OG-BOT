// OG B0T Control: the desktop app on the Boss's PC (the Boss, 2026-12-09: "the perfect app for me to open on
// desktop and manage all stored data … with controls for signal engine"). Served by the engine on
// http://127.0.0.1:7777 only, opened from the desktop icon (which carries this PC's own key). Read-only for the
// stored trade and learning data (house rule: never deleted, by anyone); the controls are the engine's.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DataPaths } from "../../src/lib/signal-engine-layout";
import { timingSafeEqual } from "node:crypto";
import { EXPLORER_HTML } from "./explorer-ui";

export const EXPLORER_PORT = 7777;

type Admin = any;
type Table = { label: string; order: string; search: string[]; date: string; hint: string };

/** What the explorer shows (all read-only). */
export const TABLES: Record<string, Table> = {
  trade_signals: {
    label: "Signals posted",
    order: "created_at",
    date: "created_at",
    search: ["market", "label", "direction", "status", "quality", "style", "timeframe"],
    hint: "Every signal card the signals bot posted, with its levels and how it went.",
  },
  signal_results: {
    label: "Signal results",
    order: "decided_at",
    date: "decided_at",
    search: ["market", "label", "direction", "outcome", "setup_key"],
    hint: "Win, loss or breakeven for each signal, in pips.",
  },
  mt5_trades: {
    label: "MT5 trades",
    order: "created_at",
    date: "created_at",
    search: [
      "market",
      "symbol",
      "label",
      "direction",
      "status",
      "order_type",
      "ticket",
      "setup_key",
    ],
    hint: "Orders the auto-trader sent to Vantage, with profit.",
  },
  signal_shadows: {
    label: "Shadow trades (learning)",
    order: "created_at",
    date: "created_at",
    search: ["market", "label", "direction", "status", "outcome", "key", "reason"],
    hint: "Every setup the scanner saw, followed as if taken: what the bot learns from.",
  },
  signal_broadcasts: {
    label: "Broadcasts",
    order: "created_at",
    date: "created_at",
    search: ["market", "timeframe", "direction"],
    hint: "Scanner alerts sent to the channel.",
  },
  signal_chat_messages: {
    label: "Group messages",
    order: "created_at",
    date: "created_at",
    search: ["market", "kind"],
    hint: "Messages the bots keep track of in the signals group.",
  },
  site_content: {
    label: "Settings & state",
    order: "updated_at",
    date: "updated_at",
    search: ["key"],
    hint: "The switchboard, learning settings, scan log and the engine's own state.",
  },
};

/** Settings that must never show in full (keys, hashes, tokens). Pure. */
export const isSecretKey = (k: string) =>
  /auth|token|secret|hash|password|apikey|api_key|\.link\./i.test(k);

const csvCell = (v: unknown) => {
  const s = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: Record<string, unknown>[]) => {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n");
};

function mask(table: string, rows: Record<string, unknown>[]) {
  if (table !== "site_content") return rows;
  return rows.map((r) =>
    isSecretKey(String(r.key)) ? { ...r, value: "•••• hidden ••••", updated_by: undefined } : r,
  );
}

type Query = { table: string; q?: string; col?: string; from?: string; to?: string; page?: number };

async function query(admin: Admin, p: Query, limit: number) {
  const t = TABLES[p.table];
  if (!t) throw new Error("unknown table");
  let qb = admin.from(p.table).select("*", { count: "exact" });
  if (p.q) {
    const cols = p.col && t.search.includes(p.col) ? [p.col] : t.search;
    const term = p.q.replace(/[%,()]/g, " ").trim();
    if (term) qb = qb.or(cols.map((c) => `${c}.ilike.%${term}%`).join(","));
  }
  if (p.from) qb = qb.gte(t.date, p.from);
  if (p.to) qb = qb.lte(t.date, `${p.to}T23:59:59.999Z`);
  const page = Math.max(0, p.page ?? 0);
  const { data, count, error } = await qb
    .order(t.order, { ascending: false, nullsFirst: false })
    .range(page * limit, page * limit + limit - 1);
  if (error) throw new Error(error.message);
  return { rows: mask(p.table, data ?? []), count: count ?? 0, page };
}

async function overview(admin: Admin) {
  const counts: Record<string, number> = {};
  await Promise.all(
    Object.keys(TABLES).map(async (t) => {
      const { count } = await admin.from(t).select("*", { count: "exact", head: true });
      counts[t] = count ?? 0;
    }),
  );
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await admin
    .from("signal_results")
    .select("outcome, pips")
    .gte("decided_at", since)
    .limit(5000);
  const week: Record<string, number> = {};
  let pips = 0;
  for (const r of (data ?? []) as { outcome: string; pips: number | null }[]) {
    week[r.outcome] = (week[r.outcome] ?? 0) + 1;
    pips += Number(r.pips) || 0;
  }
  return { counts, week, pips: Math.round(pips * 10) / 10 };
}

export type ExplorerHooks = {
  /** The cloud (engine state, orders). */
  admin: Admin;
  /** Where the stored data is read from (the PC's own copies). */
  read: Admin;
  /** The data folder's places (signal-engine-layout.ts). */
  paths: DataPaths;
  /** The PC's databases: rows, size, last copies. */
  storage: () => Record<string, unknown>;
  dir: string;
  logFile: string;
  /** Local state: version, paused, uptime, last runs. */
  local: () => Record<string, unknown>;
  /** Runs an order on this PC (the same as from the website or Telegram). */
  order: (cmd: string) => Promise<string>;
  setConnection: (on: boolean) => Promise<void>;
};

/** Size and file count of a folder and everything in it. */
function folderSize(dir: string): { mb: number; files: number } {
  let bytes = 0;
  let files = 0;
  const walk = (d: string, depth: number) => {
    if (depth > 4) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else {
        files++;
        bytes += statSync(p).size;
      }
    }
  };
  try {
    walk(dir, 0);
  } catch {
    /* missing or locked */
  }
  return { mb: Math.round((bytes / 1_048_576) * 10) / 10, files };
}

const PLACE_NAMES: Record<string, string> = {
  database: "Learning database",
  cloudCopy: "Cloud copy (live)",
  daily: "Backups · daily",
  weekly: "Backups · weekly",
  cloudNightly: "Backups · every table nightly",
  exports: "Exports (CSV)",
  logs: "Logs",
};
function folders(paths: DataPaths) {
  return Object.entries(PLACE_NAMES).map(([k, name]) => ({
    name,
    path: paths[k as keyof DataPaths],
    ...folderSize(paths[k as keyof DataPaths]),
  }));
}

function tail(file: string, lines = 300) {
  try {
    if (!existsSync(file)) return "";
    const s = readFileSync(file, "utf8");
    return s.split("\n").slice(-lines).join("\n");
  } catch {
    return "";
  }
}

/** Starts the desktop app's server on this PC only. */
export function startExplorer(token: string, h: ExplorerHooks) {
  const ok = (req: IncomingMessage) => {
    const host = (req.headers.host ?? "").split(":")[0];
    if (host !== "127.0.0.1" && host !== "localhost") return false; // no DNS tricks
    const m = /(?:^|;\s*)og_k=([^;]+)/.exec(req.headers.cookie ?? "");
    const got = Buffer.from(m?.[1] ?? "");
    const want = Buffer.from(token);
    return got.length === want.length && timingSafeEqual(got, want);
  };
  const send = (res: ServerResponse, code: number, body: unknown, type = "application/json") => {
    res.writeHead(code, {
      "content-type": type,
      "cache-control": "no-store",
      "x-frame-options": "DENY",
    });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    try {
      // The desktop icon opens /?k=…: swap it for a cookie only this app can use.
      if (url.pathname === "/" && url.searchParams.get("k") === token) {
        res.writeHead(302, {
          "set-cookie": `og_k=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`,
          location: "/",
        });
        return res.end();
      }
      if (!ok(req))
        return send(res, 401, "Open OG B0T Control from the desktop icon.", "text/plain");
      if (url.pathname === "/") return send(res, 200, EXPLORER_HTML, "text/html; charset=utf-8");
      const { engineState } = await import("../../src/lib/signal-engine.server");
      if (url.pathname === "/api/state")
        return send(res, 200, { ...(await engineState(h.admin)), local: h.local() });
      if (url.pathname === "/api/overview") return send(res, 200, await overview(h.read));
      if (url.pathname === "/api/storage")
        return send(res, 200, { ...h.storage(), folders: folders(h.paths) });
      if (url.pathname === "/api/tables")
        return send(
          res,
          200,
          Object.entries(TABLES).map(([id, t]) => ({ id, ...t })),
        );
      const p: Query = {
        table: url.searchParams.get("table") ?? "",
        q: url.searchParams.get("q") ?? undefined,
        col: url.searchParams.get("col") ?? undefined,
        from: url.searchParams.get("from") ?? undefined,
        to: url.searchParams.get("to") ?? undefined,
        page: Number(url.searchParams.get("page")) || 0,
      };
      if (url.pathname === "/api/rows") return send(res, 200, await query(h.read, p, 100));
      if (url.pathname === "/api/export") {
        const all: Record<string, unknown>[] = [];
        for (let page = 0; page < 20; page++) {
          const r = await query(h.read, { ...p, page }, 1000);
          all.push(...r.rows);
          if (r.rows.length < 1000) break;
        }
        const csv = toCsv(all);
        const name = `${p.table}-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.csv`;
        // A copy also goes in the data folder's Exports.
        try {
          writeFileSync(path.join(h.paths.exports, name), csv);
        } catch {
          /* the download still works */
        }
        res.writeHead(200, {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="${name}"`,
        });
        return res.end(csv);
      }
      if (url.pathname === "/api/log")
        return send(res, 200, tail(h.logFile), "text/plain; charset=utf-8");
      if (req.method === "POST" && url.pathname === "/api/cmd") {
        const body = await new Promise<string>((r) => {
          let s = "";
          req.on("data", (c) => (s += c));
          req.on("end", () => r(s));
        });
        const { cmd } = JSON.parse(body || "{}") as { cmd?: string };
        if (cmd === "connection-on" || cmd === "connection-off") {
          await h.setConnection(cmd === "connection-on");
          return send(res, 200, {
            ok: true,
            note: cmd === "connection-on" ? "Connection on" : "Connection off",
          });
        }
        return send(res, 200, { ok: true, note: await h.order(String(cmd)) });
      }
      return send(res, 404, "Not found", "text/plain");
    } catch (e) {
      return send(res, 500, { ok: false, error: (e as Error).message });
    }
  });
  server.on("error", () => undefined);
  server.listen(EXPLORER_PORT, "127.0.0.1");
  return server;
}
