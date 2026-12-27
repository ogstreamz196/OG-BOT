// The PC engine's server side (signal-engine.ts): the heartbeat lease the cloud's timed runs check, pairing the
// PC once with the Boss's approval, and the engine's own key. The engine's settings are handed over once, only to
// the paired PC, only after the Boss approves its code on ogbot.co.uk.
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import {
  ENGINE_AUTH_KEY,
  ENGINE_CMD_KEY,
  ENGINE_BEAT_KEY,
  ENGINE_ENV,
  ENGINE_LINK_PREFIX,
  ENGINE_STOP_KEY,
  LINK_TTL_MS,
  cleanHost,
  cleanLinkCode,
  engineHolds,
  linkCode,
  parseBeat,
  parseEngineKeys,
  withEngineKey,
  type EngineBeat,
  type EngineCmd,
  type EngineOrder,
} from "./signal-engine";
import { KEY_ALIASES } from "./key-names";

type Admin = any;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function readValue(admin: Admin, key: string): Promise<string | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  return (data as { value?: string } | null)?.value ?? null;
}
async function writeValue(admin: Admin, key: string, value: unknown) {
  const { error } = await admin
    .from("site_content")
    .upsert(
      { key, value: JSON.stringify(value), updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  return !error;
}
/** For the Boss's own controls: a save that failed is never shown as done. */
async function mustWrite(admin: Admin, key: string, value: unknown) {
  if (!(await writeValue(admin, key, value)))
    throw new Error("That didn't save, so nothing changed. Try again.");
}

/** Inside the PC engine its own calls carry this process's secret (never set on the website). */
export function isLocalEngineCall(request: Request): boolean {
  const mine = process.env.OG_ENGINE_LOCAL_SECRET ?? "";
  const got = request.headers.get("x-og-engine-local") ?? "";
  if (mine.length < 32 || got.length !== mine.length) return false;
  return timingSafeEqual(Buffer.from(mine), Buffer.from(got));
}

export async function readBeat(admin: Admin): Promise<EngineBeat | null> {
  return parseBeat(await readValue(admin, ENGINE_BEAT_KEY));
}

/** True when the PC engine is running the signals, so the cloud's timed run stands aside. Never throws. */
export async function pcEngineHolds(admin: Admin): Promise<boolean> {
  try {
    return engineHolds(await readBeat(admin));
  } catch {
    return false;
  }
}

export async function writeBeat(admin: Admin, beat: EngineBeat) {
  await writeValue(admin, ENGINE_BEAT_KEY, beat);
}

export async function engineStopped(admin: Admin): Promise<boolean> {
  return (await readValue(admin, ENGINE_STOP_KEY)) === "true";
}
/** The same for a screen: null when it couldn't be read, instead of "not stopped". */
async function engineStoppedOrUnknown(admin: Admin): Promise<boolean | null> {
  const { data, error } = await admin
    .from("site_content")
    .select("value")
    .eq("key", ENGINE_STOP_KEY)
    .maybeSingle();
  return error ? null : (data as { value?: string } | null)?.value === "true";
}
export async function setEngineStopped(admin: Admin, stop: boolean) {
  await mustWrite(admin, ENGINE_STOP_KEY, stop);
}

/* ── Pairing ─────────────────────────────────────────────────────────────── */

type LinkRow = { poll: string; at: number; host?: string; approved?: boolean; delivered?: boolean };

/** The PC asks to pair: a code for the Boss to approve and a secret only the PC keeps for polling. */
export async function startLink(
  admin: Admin,
  host?: unknown,
): Promise<{ code: string; poll: string }> {
  const code = linkCode(randomBytes(8));
  const poll = randomBytes(24).toString("base64url");
  await writeValue(admin, ENGINE_LINK_PREFIX + sha(code), {
    poll: sha(poll),
    at: Date.now(),
    host: cleanHost(host),
  } satisfies LinkRow);
  return { code, poll };
}

async function readLink(admin: Admin, code: string): Promise<LinkRow | null> {
  try {
    const row = JSON.parse((await readValue(admin, ENGINE_LINK_PREFIX + sha(code))) ?? "null");
    return row && Date.now() - row.at < LINK_TTL_MS ? (row as LinkRow) : null;
  } catch {
    return null;
  }
}

/** The Boss approves the code shown on the PC. */
export async function approveLink(admin: Admin, raw: string): Promise<boolean> {
  const code = cleanLinkCode(raw);
  const row = code ? await readLink(admin, code) : null;
  if (!code || !row || row.delivered) return false;
  await writeValue(admin, ENGINE_LINK_PREFIX + sha(code), { ...row, approved: true });
  return true;
}

/** What the engine needs from the website's server: every setting it reads that is set here. */
function engineEnv(): Record<string, string> {
  const names = new Set<string>(ENGINE_ENV);
  for (const [k, olds] of Object.entries(KEY_ALIASES)) [k, ...olds].forEach((n) => names.add(n));
  const out: Record<string, string> = {};
  for (const n of names) {
    const v = process.env[n];
    if (v) out[n] = v;
  }
  return out;
}

/** The PC polls; once approved it gets its key and settings, exactly once. */
export async function pollLink(
  admin: Admin,
  rawCode: unknown,
  poll: unknown,
): Promise<
  | { status: "waiting" | "expired" }
  | { status: "ok"; engineKey: string; env: Record<string, string> }
> {
  const code = cleanLinkCode(rawCode);
  const row = code ? await readLink(admin, code) : null;
  if (!code || !row || typeof poll !== "string" || sha(poll) !== row.poll || row.delivered)
    return { status: "expired" };
  if (!row.approved) return { status: "waiting" };
  // Mark delivered first: a second poll gets nothing.
  await writeValue(admin, ENGINE_LINK_PREFIX + sha(code), { ...row, delivered: true });
  const engineKey = `oge_${randomBytes(32).toString("base64url")}`;
  // Every PC keeps its own key: pairing one never locks another out.
  const keys = withEngineKey(parseEngineKeys(await readValue(admin, ENGINE_AUTH_KEY)), {
    hash: sha(engineKey),
    at: new Date().toISOString(),
    host: row.host,
  });
  await writeValue(admin, ENGINE_AUTH_KEY, { keys });
  return { status: "ok", engineKey, env: engineEnv() };
}

/** Whether a request comes from the paired PC engine. */
export async function engineKeyOk(admin: Admin, key: string | null): Promise<boolean> {
  if (!key || !key.startsWith("oge_")) return false;
  try {
    const mine = sha(key);
    return parseEngineKeys(await readValue(admin, ENGINE_AUTH_KEY)).some((k) => k.hash === mine);
  } catch {
    return false;
  }
}

export async function unpairEngine(admin: Admin) {
  await writeValue(admin, ENGINE_AUTH_KEY, null);
}

export async function enginePaired(admin: Admin): Promise<boolean> {
  try {
    return parseEngineKeys(await readValue(admin, ENGINE_AUTH_KEY)).length > 0;
  } catch {
    return false;
  }
}

/** The engine program, built from the deployed code (vite.config.ts), and its version. */
export async function engineBundle(): Promise<{ code: string; version: string } | null> {
  try {
    const mod = (await import("virtual:signal-engine")) as { default: string };
    if (!mod.default) return null;
    return { code: mod.default, version: sha(mod.default).slice(0, 12) };
  } catch {
    return null;
  }
}

/** The PC starter's last update report (site_content signals.engine.update). Short text only. Never throws. */
export async function engineReport(
  admin: Admin,
  body: unknown,
  keyOk: boolean,
): Promise<{ ok: boolean }> {
  try {
    const b = (body ?? {}) as Record<string, unknown>;
    const txt = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
    const row = {
      at: new Date().toISOString(),
      keyOk,
      host: cleanHost(b.host),
      note: txt(b.note, 300) ?? "",
      version: txt(b.version, 20),
      want: txt(b.want, 20),
      bad: txt(b.bad, 20),
      from: txt(b.from, 20),
      to: txt(b.to, 20),
      prev: txt(b.prev, 20),
      log: txt(b.log, 1500),
    };
    await writeValue(admin, "signals.engine.update", row);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Whether the engine PC's last update check was turned away for its key: it runs, but gets no updates. */
export function engineKeyRefused(report: string | null, host?: string): boolean {
  try {
    const r = JSON.parse(report ?? "null") as { keyOk?: boolean; host?: string } | null;
    return r?.keyOk === false && (!r.host || !host || r.host === host);
  } catch {
    return false;
  }
}

/** What the website offers the PC right now: its version, or why it couldn't be built (public, no secrets). */
export async function engineBuildStatus(): Promise<{
  version: string | null;
  error: string | null;
}> {
  try {
    const mod = (await import("virtual:signal-engine")) as { default: string; buildError?: string };
    if (!mod.default) return { version: null, error: mod.buildError || "not built" };
    return { version: sha(mod.default).slice(0, 12), error: null };
  } catch (e) {
    return { version: null, error: e instanceof Error ? e.message.slice(0, 200) : "not loaded" };
  }
}

/* ── Orders ──────────────────────────────────────────────────────────────── */

export async function sendEngineOrder(
  admin: Admin,
  cmd: EngineCmd,
  by: string,
): Promise<EngineOrder> {
  const order: EngineOrder = {
    id: randomBytes(6).toString("hex"),
    cmd,
    at: new Date().toISOString(),
    by,
  };
  await mustWrite(admin, ENGINE_CMD_KEY, order);
  return order;
}

export async function readEngineOrder(admin: Admin): Promise<EngineOrder | null> {
  try {
    return JSON.parse((await readValue(admin, ENGINE_CMD_KEY)) ?? "null") as EngineOrder | null;
  } catch {
    return null;
  }
}

/** Everything the website, Telegram and the desktop app show about the PC. */
export async function engineState(admin: Admin) {
  const [beat, stop, paired, order, helper, report] = await Promise.all([
    readBeat(admin),
    engineStoppedOrUnknown(admin),
    enginePaired(admin),
    readEngineOrder(admin),
    readHelper(admin).catch(() => null),
    readValue(admin, "signals.engine.update").catch(() => null),
  ]);
  const { helperOnline } = await import("./helper-beat");
  const laptop = helper
    ? {
        at: helper.at,
        host: helper.host,
        gpu: helper.gpu,
        ai: helper.ai,
        tailscale: helper.tailscale,
        online: helperOnline(helper),
      }
    : null;
  return {
    beat,
    running: engineHolds(beat),
    stopped: stop === true,
    /** False when the on/off switch couldn't be read: show "unknown", never "on". */
    stopKnown: stop !== null,
    paired,
    order,
    laptop,
    keyRefused: engineKeyRefused(report, beat?.host),
  };
}

async function readHelper(admin: Admin): Promise<import("./helper-beat").HelperBeat | null> {
  const { HELPER_KEY } = await import("./helper-beat");
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", HELPER_KEY)
    .maybeSingle();
  try {
    return JSON.parse(
      String((data as { value?: string } | null)?.value ?? ""),
    ) as import("./helper-beat").HelperBeat;
  } catch {
    return null;
  }
}

/**
 * The laptop's once-a-minute check-in (helper-beat.ts). Writes at most every 30 seconds; a different laptop token is
 * only taken once the stored one has gone quiet. Never throws.
 */
export async function helperBeat(
  admin: Admin,
  body: unknown,
): Promise<{ ok: boolean; reason?: string }> {
  const hb = await import("./helper-beat");
  const b = hb.cleanHelperBeat(body);
  if (!b) return { ok: false, reason: "bad_beat" };
  const { createHash } = await import("node:crypto");
  const tokenHash = createHash("sha256").update(b.token).digest("hex");
  const stored = await readHelper(admin).catch(() => null);
  if (!hb.helperMayWrite(stored, tokenHash)) return { ok: false, reason: "another_laptop" };
  if (stored && stored.tokenHash === tokenHash && Date.now() - Date.parse(stored.at) < 30_000)
    return { ok: true };
  const next: import("./helper-beat").HelperBeat = {
    at: new Date().toISOString(),
    host: b.host,
    gpu: b.gpu,
    ai: b.ai,
    tailscale: b.tailscale,
    tokenHash,
  };
  const { error } = await admin
    .from("site_content")
    .upsert(
      { key: hb.HELPER_KEY, value: JSON.stringify(next), updated_at: next.at },
      { onConflict: "key" },
    );
  return error ? { ok: false, reason: "not_saved" } : { ok: true };
}
