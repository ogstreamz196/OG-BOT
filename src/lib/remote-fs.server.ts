// Server side of the member's remote files (remote-fs.ts has the shared shapes and the path jail). Three
// jobs: (1) remember whether a member switched remote files on, (2) carry commands to their bot and results
// back, (3) hand out short-lived signed links so file bytes move straight between the bot and the browser
// through the hub's private "copier-transit" bucket, never through the database or the signals feed.
//
// Everything is partitioned by the member's key id, and the bot only ever receives commands on its own
// authenticated feed, so one member's commands never reach another's bot. Nothing here ever runs a file.

import { hubConfig } from "./ai-keys.server";
import { parseCommand, type RfsCommand, type RfsResult } from "./remote-fs";

type Admin = any;

const ON = (id: string) => `copier.rfs.on.${id}`;
const QUEUE = (id: string) => `copier.rfs.q.${id}`;
const RESULT = (id: string) => `copier.rfs.r.${id}`;
const BUCKET = "copier-transit";
/** A command the bot hasn't collected is dropped after this long. */
const CMD_TTL_MS = 5 * 60_000;
/** A result waits this long for the browser to read it. */
const RESULT_TTL_MS = 10 * 60_000;

async function readJson<T>(admin: Admin, key: string): Promise<T | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  const raw = (data as { value?: string } | null)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
async function writeJson(admin: Admin, key: string, value: unknown): Promise<void> {
  const at = new Date().toISOString();
  await admin
    .from("site_content")
    .upsert({ key, value: JSON.stringify(value), updated_at: at }, { onConflict: "key" });
}

/* ── on / off ───────────────────────────────────────────────────────────── */

export async function rfsEnabled(admin: Admin, id: string): Promise<boolean> {
  const { data } = await admin.from("site_content").select("value").eq("key", ON(id)).maybeSingle();
  return (data as { value?: string } | null)?.value === "1";
}
export async function setRfsEnabled(admin: Admin, id: string, on: boolean): Promise<void> {
  await admin
    .from("site_content")
    .upsert(
      { key: ON(id), value: on ? "1" : "0", updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  if (!on) await admin.from("site_content").delete().eq("key", QUEUE(id));
}

/* ── commands out (added to the bot's feed) and results back ──────────────── */

type QueuedCommand = RfsCommand & { at: number };

export async function enqueue(admin: Admin, id: string, cmd: RfsCommand): Promise<void> {
  const q = (await readJson<QueuedCommand[]>(admin, QUEUE(id))) ?? [];
  const fresh = q.filter((c) => Date.now() - c.at < CMD_TTL_MS).slice(-20);
  fresh.push({ ...cmd, at: Date.now() });
  await writeJson(admin, QUEUE(id), fresh);
}

/** The bot's pending commands, cleared as they're handed over (delivered once). Only when switched on. */
export async function takeCommands(admin: Admin, id: string): Promise<RfsCommand[]> {
  if (!(await rfsEnabled(admin, id))) return [];
  const q = await readJson<QueuedCommand[]>(admin, QUEUE(id));
  if (!q || q.length === 0) return [];
  await admin.from("site_content").delete().eq("key", QUEUE(id));
  return q
    .filter((c) => Date.now() - c.at < CMD_TTL_MS)
    .map((c) => parseCommand(c))
    .filter((c): c is RfsCommand => !!c);
}

export async function putResult(admin: Admin, id: string, result: RfsResult): Promise<void> {
  const map =
    (await readJson<Record<string, { at: number; result: RfsResult }>>(admin, RESULT(id))) ?? {};
  for (const k of Object.keys(map)) if (Date.now() - map[k].at > RESULT_TTL_MS) delete map[k];
  map[result.id] = { at: Date.now(), result };
  await writeJson(admin, RESULT(id), map);
}

export async function readResult(
  admin: Admin,
  id: string,
  cmdId: string,
): Promise<RfsResult | null> {
  const map = await readJson<Record<string, { at: number; result: RfsResult }>>(admin, RESULT(id));
  const hit = map?.[cmdId];
  return hit && Date.now() - hit.at < RESULT_TTL_MS ? hit.result : null;
}

/* ── transit: signed links to the hub's private bucket ────────────────────── */

async function storage(path: string, init: RequestInit = {}): Promise<Response | null> {
  const cfg = hubConfig();
  if (!cfg) return null;
  const headers: Record<string, string> = {
    apikey: cfg.key,
    Authorization: `Bearer ${cfg.key}`,
    "Content-Type": "application/json",
    ...((init.headers as Record<string, string>) ?? {}),
  };
  try {
    return await fetch(`${cfg.url}/storage/v1/${path}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return null;
  }
}

/** Whether transit is configured (the hub key is set). */
export function transitReady(): boolean {
  return !!hubConfig();
}

const object = (id: string, token: string) => `${id}/${token}`;
export const transitToken = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/** A link the holder can PUT a file to (used to move bytes INTO the bucket). Null when not configured. */
export async function signedUpload(
  id: string,
  token: string,
): Promise<{ url: string; path: string } | null> {
  const cfg = hubConfig();
  if (!cfg) return null;
  const path = object(id, token);
  const res = await storage(`object/upload/sign/${BUCKET}/${path}`, { method: "POST", body: "{}" });
  if (!res || !res.ok) return null;
  const body = (await res.json().catch(() => null)) as { url?: string } | null;
  if (!body?.url) return null;
  // The API returns a path beginning with /object/...; make it absolute.
  return { url: `${cfg.url}/storage/v1${body.url.startsWith("/") ? "" : "/"}${body.url}`, path };
}

/** A link the holder can GET the file from (used to move bytes OUT of the bucket). Null when not configured. */
export async function signedDownload(id: string, token: string): Promise<string | null> {
  const cfg = hubConfig();
  if (!cfg) return null;
  const res = await storage(`object/sign/${BUCKET}/${object(id, token)}`, {
    method: "POST",
    body: JSON.stringify({ expiresIn: 600 }),
  });
  if (!res || !res.ok) return null;
  const body = (await res.json().catch(() => null)) as { signedURL?: string } | null;
  if (!body?.signedURL) return null;
  return `${cfg.url}/storage/v1${body.signedURL}`;
}

/** Remove a transit object once it's been moved (best effort). */
export async function dropTransit(id: string, token: string): Promise<void> {
  await storage(`object/${BUCKET}/${object(id, token)}`, { method: "DELETE" }).catch(
    () => undefined,
  );
}
