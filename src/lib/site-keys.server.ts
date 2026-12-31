// Keys the Boss sends to this website from OG Messenger (the Boss, 2026-12-31: "do it on my og messenger secrets"). Only the
// Intel's own copy can take them: they go into site.env beside the site server, which starts the site again with them.
// It needs the Forge's own sign-in on an approved device AND a fresh "It's me" for exactly these values: the approval holds a
// fingerprint of them, works once and lasts five minutes. A value is never logged and never sent back.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { forgeHeaders, forgeOwner } from "./forge-songs.server";

const FORGE = "https://hukxeaewihywbkstkgyf.supabase.co";
const FORGE_KEY = "sb_publishable_bODYUbyzyXONVaERogULBw_-_6nfdrq"; // public by design
/** What may be sent, and what a real one looks like. Nothing else in site.env can be changed from outside. */
export const SENDABLE: Record<string, RegExp> = {
  STRIPE_SECRET_KEY: /^(sk|rk)_live_\w{20,250}$/,
  STRIPE_WEBHOOK_SECRET: /^whsec_[\w+/=-]{20,200}$/,
  SUNO_API_KEY: /^[\w-]{20,200}$/,
};
type Row = { name: string; value: string };

/** What "It's me" approves: these names and values. "B_" can't start a real public key, so a key move can't be used here. */
export function mark(nonce: string, rows: Row[]): string {
  const all = [...rows].sort((a, b) => (a.name < b.name ? -1 : 1)).map((r) => [r.name, r.value]);
  return `B_${createHash("sha256")
    .update(JSON.stringify([nonce, all]))
    .digest("base64url")}${nonce}`;
}

/** The file with these lines changed or added; everything else stays as it was. Pure + tested. */
export function withKeys(text: string, rows: Row[]): string {
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  while (lines.length && !lines.at(-1)) lines.pop();
  for (const r of rows) {
    const is = (l: string) => l.trim().startsWith(`${r.name}=`);
    const at = lines.findIndex(is);
    const line = `${r.name}=${r.value}`;
    if (at < 0) lines.push(line);
    else {
      lines[at] = line;
      for (let i = lines.length - 1; i > at; i--) if (is(lines[i]!)) lines.splice(i, 1); // a second one would win
    }
  }
  return lines.join(nl) + nl;
}

/** site.env, only when this is the Intel's site server running it (versions/<commit> is the working folder). */
export function envFile(cwd = process.cwd()): string | null {
  const home = path.resolve(cwd, "..", "..");
  const file = path.join(home, "site.env");
  return path.basename(path.dirname(path.resolve(cwd))) === "versions" &&
    fs.existsSync(path.join(home, "site-server.mjs")) &&
    fs.existsSync(file)
    ? file
    : null;
}

/** Written in place, so the file keeps its lock (administrators only). A failed write puts the old text back. */
export function putKeys(file: string, rows: Row[]) {
  const old = fs.readFileSync(file, "utf8");
  const text = withKeys(old, rows);
  try {
    fs.writeFileSync(file, text, "utf8");
    if (fs.readFileSync(file, "utf8") !== text) throw new Error("not written in full");
  } catch (e) {
    fs.writeFileSync(file, old, "utf8");
    throw e;
  }
}

/** Asks Stripe two read-only questions with the key. Null when it's fine. */
async function stripeSays(key: string, get: typeof fetch): Promise<string | null> {
  for (const what of ["checkout/sessions", "subscriptions"]) {
    const r = await get(`https://api.stripe.com/v1/${what}?limit=1`, {
      headers: { authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 401) return "Stripe doesn't know that STRIPE_SECRET_KEY.";
    if (r.status === 403) return "Stripe says that STRIPE_SECRET_KEY isn't allowed to handle payments. Use the full secret key.";
    if (!r.ok) return "Stripe couldn't check the key just now. Try again.";
  }
  return null;
}

type Deps = {
  get?: typeof fetch;
  owner?: typeof forgeOwner;
  file?: string | null;
  restart?: () => void;
  up?: number;
  env?: Record<string, string | undefined>;
};
export async function answerSiteKeys(request: Request, d: Deps = {}): Promise<Response> {
  const headers = forgeHeaders(request);
  const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  const get = d.get ?? fetch;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  const who = await (d.owner ?? forgeOwner)(token);
  if (who === "down") return say({ error: "Couldn't check your sign-in. Try again." }, 502);
  if (!who) return say({ error: "Sign in with your own account on an approved device." }, 401);
  const file = d.file === undefined ? envFile() : d.file;
  const env = d.env ?? process.env;
  if (request.method === "GET")
    return say({ here: !!file, has: Object.keys(SENDABLE).filter((n) => env[n]?.trim()) });
  if (!file) return say({ error: "This copy of the website isn't the one on the Intel." }, 409);
  // The site server gives up on a version that stops three times in three minutes, so changes are kept apart.
  if ((d.up ?? process.uptime()) < 100) return say({ error: "The website has only just started. Try again in two minutes." }, 429);

  const raw = await request.text();
  let b: { id?: unknown; nonce?: unknown; keys?: unknown } | null = null;
  try {
    if (raw.length < 4000) b = JSON.parse(raw);
  } catch {
    /* said below */
  }
  const rows = (Array.isArray(b?.keys) ? b.keys : []) as Row[];
  const names = rows.map((r) => r?.name);
  if (
    !b ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(b.id ?? "")) ||
    typeof b.nonce !== "string" ||
    !/^[\w-]{42}$/.test(b.nonce) ||
    !rows.length ||
    new Set(names).size !== names.length
  )
    return say({ error: "Ask again." }, 400);
  for (const r of rows) {
    if (typeof r?.name !== "string" || !Object.hasOwn(SENDABLE, r.name)) return say({ error: "The website doesn't take that name." }, 400);
    if (typeof r.value !== "string" || !SENDABLE[r.name]!.test(r.value)) return say({ error: `${r.name} doesn't look right. Nothing was changed.` }, 400);
  }
  try {
    // Checked before the approval is used up, so a wrong key costs no second press.
    const stripe = rows.find((r) => r.name === "STRIPE_SECRET_KEY");
    const no = stripe && (await stripeSays(stripe.value, get));
    if (no) return say({ error: `${no} Nothing was changed.` }, 400);
    const r = await get(`${FORGE}/rest/v1/rpc/key_move_take`, {
      method: "POST",
      headers: { apikey: FORGE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ p_id: b.id }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok || (await r.json()) !== mark(b.nonce, rows))
      return say({ error: "That wasn't approved, or was already used. Ask again." }, 403);
    putKeys(file, rows);
  } catch (e) {
    console.error("[site-keys]", (e as Error).name);
    return say({ error: "The website couldn't save them. Nothing was changed." }, 502);
  }
  console.log("[site-keys] changed:", names.join(", "));
  (d.restart ?? (() => void setTimeout(() => process.exit(0), 1500)))();
  return say({ ok: true, saved: names });
}
