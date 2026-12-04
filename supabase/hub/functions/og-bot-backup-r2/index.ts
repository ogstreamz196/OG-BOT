// OG B0T's nightly backup to Cloudflare R2 (the Boss, 2026-12-04, backup option C). Runs in the OGSTREAMZ
// hub, started by the hub's pg_cron job "og-bot-backup-r2" at 03:17 UTC. It copies every table of the live
// backup (og_bot_backup, kept up to date each minute by OG B0T's hub-backup.server.ts) into the R2 bucket
// og-bot-backups as og-bot/<YYYY-MM-DD>/<table>.ndjson.gz (one JSON row per line, gzipped) plus a
// manifest.json. Nothing in the bucket is ever deleted.
//
// Secrets (hub Edge Function secrets, the Boss enters them): the Boss's Cloudflare API key as
// CLOUDFLARE_API_TOKEN (or CLOUDFLARE_R2_TOKEN / CF_API_TOKEN / CODUB_CLOUDFLARE_API_TOKEN), with Account →
// Workers R2 Storage → Edit, optional CLOUDFLARE_ACCOUNT_ID (else the token's first
// account). Without the token it does nothing and says so. The cron passes the vault secret
// og_backup_cron_key; nobody else can start it.
import { createClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "og-bot-backups";
const PAGE = 2000;
/** Hands the rest to a fresh run before the edge time limit. */
const BUDGET_MS = 110_000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function accountId(token: string): Promise<string | null> {
  const set = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  if (set) return set;
  const r = await fetch("https://api.cloudflare.com/client/v4/accounts?per_page=5", {
    headers: { Authorization: `Bearer ${token}` },
  });
  const j = await r.json().catch(() => null);
  return j?.result?.[0]?.id ?? null;
}

async function put(token: string, account: string, key: string, body: Uint8Array, type: string) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${BUCKET}/objects/${key
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  const r = await fetch(url, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": type },
    body,
  });
  if (!r.ok) throw new Error(`R2 ${r.status}`);
  await r.body?.cancel();
}

Deno.serve(async (req) => {
  const started = Date.now();
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const body = await req.json().catch(() => ({}));
  const { data: ok } = await db.rpc("og_bot_backup_cron_ok", { p_key: String(body?.key ?? "") });
  if (ok !== true) return json({ error: "forbidden" }, 403);

  const note = (error: string | null) => db.rpc("og_bot_backup_note", { p_name: "_r2", p_error: error });
  // The Boss's own Cloudflare key, under whichever name it was saved (the Boss, 2026-12-04: "use my
  // codub / cloudflare key"). It needs Workers R2 Storage: Edit.
  const token = ["CLOUDFLARE_R2_TOKEN", "CLOUDFLARE_API_TOKEN", "CF_API_TOKEN", "CODUB_CLOUDFLARE_API_TOKEN"]
    .map((k) => Deno.env.get(k)?.trim())
    .find((v) => !!v);
  if (!token) {
    await note("no Cloudflare key set (CLOUDFLARE_API_TOKEN)");
    return json({ ok: false, reason: "no token" });
  }
  try {
    const account = await accountId(token);
    if (!account) throw new Error("no Cloudflare account for this token");
    const day = String(body?.day ?? new Date().toISOString().slice(0, 10));
    const { data: tables, error } = await db.rpc("og_bot_backup_tables");
    if (error) throw new Error(error.message);
    const list = ((tables ?? []) as { table_name: string; approx_rows: number }[]).filter(
      (t) => !t.table_name.startsWith("_"),
    );
    const from = Math.max(0, Number(body?.start) || 0);
    const done: { table: string; rows: number; bytes: number }[] = Array.isArray(body?.done) ? body.done : [];
    for (let i = from; i < list.length; i++) {
      if (Date.now() - started > BUDGET_MS) {
        // Carry on in a fresh run (the edge time limit), from this table.
        fetch(`${url}/functions/v1/og-bot-backup-r2`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: body.key, day, start: i, done }),
        }).catch(() => {});
        await new Promise((r) => setTimeout(r, 1500));
        return json({ ok: true, continued: i, done: done.length });
      }
      const t = list[i].table_name;
      const lines: string[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const { data: rows, error: e } = await db.rpc("og_bot_backup_page", {
          p_table: t,
          p_offset: offset,
          p_limit: PAGE,
        });
        if (e) throw new Error(`${t}: ${e.message}`);
        const arr = (rows ?? []) as unknown[];
        for (const r of arr) lines.push(JSON.stringify(r));
        if (arr.length < PAGE) break;
      }
      const gz = await gzip(lines.join("\n") + (lines.length ? "\n" : ""));
      await put(token, account, `og-bot/${day}/${t}.ndjson.gz`, gz, "application/gzip");
      done.push({ table: t, rows: lines.length, bytes: gz.length });
    }
    const manifest = new TextEncoder().encode(
      JSON.stringify({ day, finished_at: new Date().toISOString(), tables: done }, null, 2),
    );
    await put(token, account, `og-bot/${day}/manifest.json`, manifest, "application/json");
    await note(null);
    return json({ ok: true, day, tables: done.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "error";
    await note(msg.slice(0, 300));
    return json({ ok: false, error: msg }, 500);
  }
});
