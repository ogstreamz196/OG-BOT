// OG B0T's nightly backup to Cloudflare R2 (the Boss, 2026-12-04, backup option C). Runs in the OGSTREAMZ hub.
// The hub's pg_cron job "og-bot-backup-r2" starts it every minute from 03:17 to 06:59 UTC. Each run copies the
// next few megabytes of the live database (og_bot) into the R2 bucket og-bot-backups, and once the day is
// finished the remaining runs do nothing (see steps.ts for why).
//
// Files: og-bot-live/<YYYY-MM-DD>/<table>.ndjson.gz, one JSON row per line, gzipped. A big table is split into
// <table>.0001.ndjson.gz, .0002 and so on. manifest.json is written last and lists every table's files and
// rows. Nothing in the bucket is ever deleted.
//
// Secrets (hub Edge Function secrets, the Boss enters them): the Boss's Cloudflare API key as
// CLOUDFLARE_API_TOKEN (or CLOUDFLARE_R2_TOKEN / CF_API_TOKEN / CODUB_CLOUDFLARE_API_TOKEN), with Account →
// Workers R2 Storage → Edit, optional CLOUDFLARE_ACCOUNT_ID (else the token's first account). Without the token
// it does nothing and says so. The cron passes the vault secret og_backup_cron_key; nobody else can start it.
import postgres from "npm:postgres@3.4.7";
import { type Db, runStep, type Store } from "./steps.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const BUCKET = "og-bot-backups";
const API = "https://api.cloudflare.com/client/v4/accounts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function accountId(token: string): Promise<string> {
  const set = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  if (set) return set;
  const r = await fetch(`${API}?per_page=5`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => null);
  const id = j?.result?.[0]?.id;
  if (!id) throw new Error("no Cloudflare account for this token");
  return id;
}

function r2(token: string, account: string): Store {
  const url = (key: string) =>
    `${API}/${account}/r2/buckets/${BUCKET}/objects/${key.split("/").map(encodeURIComponent).join("/")}`;
  const headers = { Authorization: `Bearer ${token}` };
  return {
    async get(key) {
      const r = await fetch(url(key), { headers });
      if (r.ok) return await r.text();
      await r.body?.cancel();
      if (r.status === 404) return null;
      throw new Error(`R2 read ${r.status}`);
    },
    async put(key, body, type) {
      const r = await fetch(url(key), {
        method: "PUT",
        headers: { ...headers, "Content-Type": type },
        body,
      });
      await r.body?.cancel();
      if (!r.ok) throw new Error(`R2 ${r.status}`);
    },
  };
}

async function step(sql: postgres.Sql, day: string) {
  const db: Db = async (text, params = []) => [...(await sql.unsafe(text, params))];
  const note = (error: string | null) => sql`select public.og_bot_backup_note('_r2', ${error})`;
  // One run at a time. The lock goes with the connection, so a killed run can't leave it behind.
  const [lock] = await sql`select pg_try_advisory_lock(hashtext('og-bot-backup-r2')) as ok`;
  if (!lock.ok) return;
  try {
    // The Boss's own Cloudflare key, under whichever name it was saved (the Boss, 2026-12-04: "use my
    // codub / cloudflare key"). It needs Workers R2 Storage: Edit.
    const token = [
      "CLOUDFLARE_R2_TOKEN",
      "CLOUDFLARE_API_TOKEN",
      "CF_API_TOKEN",
      "CODUB_CLOUDFLARE_API_TOKEN",
    ]
      .map((k) => Deno.env.get(k)?.trim())
      .find((v) => !!v);
    if (!token) throw new Error("no Cloudflare key set (CLOUDFLARE_API_TOKEN)");
    const { progress, status, worked } = await runStep(db, r2(token, await accountId(token)), day);
    if (worked) {
      await note(status);
      console.log(
        `backup ${day}: ${progress.done.length} tables done, now ${progress.current?.table ?? "-"}`,
      );
    }
  } catch (e) {
    await note((e instanceof Error ? e.message : "error").slice(0, 300));
  }
}

Deno.serve(async (req) => {
  const body = await req.json().catch(() => ({}));
  const key = String(body?.key ?? "");
  if (key.length < 32) return json({ error: "forbidden" }, 403);
  const day = String(body?.day ?? new Date().toISOString().slice(0, 10));
  const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
  });
  let ok = false;
  try {
    const [r] = await sql`select public.og_bot_backup_cron_ok(${key}) as ok`;
    ok = r.ok === true;
  } catch {
    await sql.end({ timeout: 2 }).catch(() => {});
    return json({ error: "database not reachable" }, 503);
  }
  if (!ok || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    await sql.end({ timeout: 2 });
    return json({ error: "forbidden" }, 403);
  }
  // The cron doesn't wait for the answer, so the work goes on after it.
  EdgeRuntime.waitUntil(step(sql, day).finally(() => sql.end({ timeout: 5 })));
  return json({ ok: true, day }, 202);
});
