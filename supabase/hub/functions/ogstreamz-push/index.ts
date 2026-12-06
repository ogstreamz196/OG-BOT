// ogstreamz-push: web push (phone and browser notifications without Telegram) for every OGSTREAMZ app,
// first OG B0T Signals (the Boss's to-do, 2026-12-05). Each app's VAPID key pair is made here on first use
// and kept in the hub database (ogstreamz_push.vapid), so nobody ever types or sees a key. Callers must
// hold a hub server key (the same check as ogstreamz-ai and ogstreamz-metaapi).
//
//   POST { action: "key", app }                                   → { publicKey }
//   POST { action: "subscribe", app, user_id, subscription, prefs } → { ok }
//   POST { action: "unsubscribe", app, endpoint }                  → { ok }
//   POST { action: "prefs", app, user_id, prefs }                  → { ok, devices }
//   POST { action: "status", app, user_id }                        → { devices, prefs }
//   POST { action: "send", app, kind, title, body, url, user_ids? } → { sent, gone }
//
// A device only gets a kind its member hasn't switched off (prefs[kind] !== false). Devices the push
// service says are gone (404/410) are removed. Deployed with JWT checks off: this checks the caller itself.
import webpush from "npm:web-push@3.6.7";
import postgres from "npm:postgres@3.4.4";

const env = (k: string) => Deno.env.get(k)?.trim() || "";
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sql = postgres(env("SUPABASE_DB_URL"), { max: 3, prepare: false });

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const trusted = new Map<string, number>();
async function isHubServer(req: Request): Promise<boolean> {
  const key =
    req.headers.get("apikey")?.trim() ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ||
    "";
  if (!key || key.startsWith("sb_publishable_")) return false;
  if (key === env("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const h = await sha(key);
  if ((trusted.get(h) ?? 0) > Date.now()) return true;
  try {
    const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/admin/users?per_page=1`, {
      headers: { apikey: key, ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }) },
      signal: AbortSignal.timeout(5_000),
    });
    if (!r.ok) return false;
  } catch {
    return false;
  }
  trusted.set(h, Date.now() + 10 * 60_000);
  return true;
}

const APP = /^[a-z][a-z0-9_]{1,30}$/;
const KIND = /^[a-z][a-z0-9_]{0,20}$/;
const UUID = /^[0-9a-f-]{36}$/i;

/** The app's key pair, made the first time it's needed. */
async function keys(app: string): Promise<{ publicKey: string; privateKey: string }> {
  const [row] = await sql`select public_key, private_key from ogstreamz_push.vapid where app = ${app}`;
  if (row) return { publicKey: row.public_key, privateKey: row.private_key };
  const made = webpush.generateVAPIDKeys();
  await sql`insert into ogstreamz_push.vapid (app, public_key, private_key)
            values (${app}, ${made.publicKey}, ${made.privateKey}) on conflict (app) do nothing`;
  const [again] = await sql`select public_key, private_key from ogstreamz_push.vapid where app = ${app}`;
  return { publicKey: again.public_key, privateKey: again.private_key };
}

/** Only true/false switches with short names are kept. */
function cleanPrefs(p: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!p || typeof p !== "object") return out;
  for (const [k, v] of Object.entries(p as Record<string, unknown>))
    if (KIND.test(k) && typeof v === "boolean") out[k] = v;
  return out;
}

const text = (v: unknown, n: number) => String(v ?? "").slice(0, n);

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  if (!(await isHubServer(req))) return reply({ error: "not allowed" }, 401);
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return reply({ error: "bad body" }, 400);
  }
  const app = String(b.app ?? "");
  if (!APP.test(app)) return reply({ error: "bad app" }, 400);
  try {
    switch (b.action) {
      case "key":
        return reply({ publicKey: (await keys(app)).publicKey });

      case "subscribe": {
        const user = String(b.user_id ?? "");
        const s = b.subscription as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
        const endpoint = text(s?.endpoint, 1000);
        const p256dh = text(s?.keys?.p256dh, 200);
        const auth = text(s?.keys?.auth, 100);
        if (!UUID.test(user) || !/^https:\/\//.test(endpoint) || !p256dh || !auth)
          return reply({ error: "bad subscription" }, 400);
        const prefs = cleanPrefs(b.prefs);
        await sql`insert into ogstreamz_push.subscriptions (app, user_id, endpoint, p256dh, auth, prefs)
                  values (${app}, ${user}, ${endpoint}, ${p256dh}, ${auth}, ${sql.json(prefs)})
                  on conflict (app, endpoint) do update set user_id = excluded.user_id,
                    p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs, updated_at = now()`;
        return reply({ ok: true });
      }

      case "unsubscribe": {
        const endpoint = text(b.endpoint, 1000);
        await sql`delete from ogstreamz_push.subscriptions where app = ${app} and endpoint = ${endpoint}`;
        return reply({ ok: true });
      }

      case "prefs": {
        const user = String(b.user_id ?? "");
        if (!UUID.test(user)) return reply({ error: "bad user" }, 400);
        const rows = await sql`update ogstreamz_push.subscriptions set prefs = ${sql.json(cleanPrefs(b.prefs))},
                                 updated_at = now() where app = ${app} and user_id = ${user} returning id`;
        return reply({ ok: true, devices: rows.length });
      }

      case "status": {
        const user = String(b.user_id ?? "");
        if (!UUID.test(user)) return reply({ error: "bad user" }, 400);
        const rows = await sql`select prefs from ogstreamz_push.subscriptions
                               where app = ${app} and user_id = ${user} order by updated_at desc`;
        return reply({ devices: rows.length, prefs: rows[0]?.prefs ?? null });
      }

      case "send": {
        const kind = String(b.kind ?? "");
        if (!KIND.test(kind)) return reply({ error: "bad kind" }, 400);
        const ids = Array.isArray(b.user_ids)
          ? (b.user_ids as unknown[]).map(String).filter((u) => UUID.test(u)).slice(0, 5000)
          : null;
        if (ids && !ids.length) return reply({ sent: 0, gone: 0 });
        const subs = ids
          ? await sql`select id, endpoint, p256dh, auth from ogstreamz_push.subscriptions
                      where app = ${app} and user_id = any(${ids}::uuid[])
                        and coalesce((prefs->>${kind})::boolean, true)`
          : await sql`select id, endpoint, p256dh, auth from ogstreamz_push.subscriptions
                      where app = ${app} and coalesce((prefs->>${kind})::boolean, true)`;
        if (!subs.length) return reply({ sent: 0, gone: 0 });
        const k = await keys(app);
        const payload = JSON.stringify({
          title: text(b.title, 80) || "OG B0T",
          body: text(b.body, 240),
          url: /^\/[^/]/.test(String(b.url ?? "")) ? text(b.url, 200) : "/",
          tag: `${kind}-${text(b.tag, 60)}`,
        });
        let sent = 0;
        const gone: string[] = [];
        for (let i = 0; i < subs.length; i += 25) {
          await Promise.all(
            subs.slice(i, i + 25).map(async (s) => {
              try {
                await webpush.sendNotification(
                  { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                  payload,
                  {
                    vapidDetails: {
                      subject: "https://ogbot.co.uk",
                      publicKey: k.publicKey,
                      privateKey: k.privateKey,
                    },
                    TTL: 3600,
                    urgency: "high",
                  },
                );
                sent++;
              } catch (e) {
                const code = (e as { statusCode?: number }).statusCode;
                if (code === 404 || code === 410) gone.push(s.id);
              }
            }),
          );
        }
        if (gone.length) await sql`delete from ogstreamz_push.subscriptions where id = any(${gone}::uuid[])`;
        return reply({ sent, gone: gone.length });
      }

      default:
        return reply({ error: "unknown action" }, 400);
    }
  } catch (e) {
    console.error("[ogstreamz-push]", (e as Error).message);
    return reply({ error: "push failed" }, 500);
  }
});
