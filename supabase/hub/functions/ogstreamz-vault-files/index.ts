// ogstreamz-vault-files: copies files into OG VAULT's download storage and lists each one in an OG VAULT
// folder (the Boss, 2026-12-02: sub apps' screenshots and set-up guides "live inside OG VAULT dev mode >
// admin > OG HUB > OG B0T > OG BOT STUDIO > SUB APPS > x").
//
// It only works through public.hub_vault_files (RLS on, no policies), which only an admin can add rows to
// (SQL / service role), so calling it never copies anything that wasn't queued. Each call takes the queued
// rows, downloads source_url (https), puts it in the download storage (R2) at r2_key and, with a
// category_id, lists it in that folder (public.apps, staff only). The storage keys stay inside the hub.
//
//   POST {}  (any hub JWT; verify_jwt on)  ->  { stored, failed }
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

type Row = {
  id: string;
  source_url: string;
  r2_key: string;
  title: string;
  description: string | null;
  category_id: string | null;
  icon_url: string | null;
  content_type: string | null;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const update = (id: string, v: Record<string, unknown>) =>
    db.from("hub_vault_files").update({ ...v, updated_at: new Date().toISOString() }).eq("id", id);
  const { data: s } = await db
    .from("storage_settings")
    .select("bucket, account_id, access_key_id, secret_access_key, public_base_url, enabled")
    .eq("enabled", true)
    .limit(1)
    .maybeSingle();
  if (!s) return json({ error: "no download storage set up" }, 503);
  const r2 = new AwsClient({
    accessKeyId: s.access_key_id,
    secretAccessKey: s.secret_access_key,
    service: "s3",
    region: "auto",
  });
  const { data } = await db.from("hub_vault_files").select("*").eq("status", "queued").order("created_at").limit(25);
  const out = { stored: 0, failed: 0 };
  for (const f of (data ?? []) as Row[]) {
    try {
      if (!/^https:\/\//.test(f.source_url)) throw new Error("source must be https");
      const src = await fetch(f.source_url, { signal: AbortSignal.timeout(60_000) });
      if (!src.ok) throw new Error(`source answered ${src.status}`);
      const bytes = new Uint8Array(await src.arrayBuffer());
      const type = f.content_type || src.headers.get("content-type") || "application/octet-stream";
      const key = f.r2_key.replace(/^\/+/, "");
      const put = await r2.fetch(`https://${s.account_id}.r2.cloudflarestorage.com/${s.bucket}/${key}`, {
        method: "PUT",
        body: bytes,
        headers: { "Content-Type": type },
      });
      if (!put.ok) throw new Error(`storage refused the upload (${put.status})`);
      const publicUrl = `${String(s.public_base_url).replace(/\/+$/, "")}/${key}`;
      let appRowId: string | null = null;
      if (f.category_id) {
        const size = bytes.length >= 1048576 ? `${(bytes.length / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes.length / 1024)} KB`;
        const { data: row } = await db
          .from("apps")
          .insert({
            title: f.title,
            package_name: "",
            version: "1.0.0",
            build_number: 1,
            description: f.description ?? "",
            tier: "free",
            audiences: ["staff"],
            is_active: true,
            is_featured: false,
            category_id: f.category_id,
            icon_url: f.icon_url ?? (type.startsWith("image/") ? publicUrl : null),
            screenshots: [],
            apk_url: publicUrl,
            file_size: size,
            sort_order: 1,
          })
          .select("id")
          .maybeSingle();
        appRowId = (row as { id?: string } | null)?.id ?? null;
      }
      await update(f.id, { status: "stored", public_url: publicUrl, app_row_id: appRowId, error: null });
      out.stored++;
    } catch (e) {
      await update(f.id, { status: "failed", error: (e as Error).message.slice(0, 300) });
      out.failed++;
    }
  }
  return json(out);
});
