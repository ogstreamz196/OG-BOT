// ogstreamz-ltx: the OGSTREAMZ hub's shared LTX video helper (the Boss, 2026-12-01: "use LTX to create promo
// videos for TikTok and YouTube … add the videos in relevant folders inside OG VAULT").
//
// It only works through public.hub_ltx_jobs (RLS on, no policies), which only an admin can add rows to (SQL / service role), so
// calling it never starts new spending: each call
//   1. sends every queued job to LTX (async text-to-video, the job's own model, size, length and audio),
//   2. checks the ones LTX is making, and when one is done downloads the MP4, puts it in OG VAULT's download
//      storage (R2, files/og-hub/<app>-media-…) and lists it in its OG VAULT folder (public.apps, staff only),
//   3. logs the status, the public link and the cost on the job row.
// The LTX key (LTX_API_KEY) and the storage keys stay inside the hub: never returned, never logged.
//
//   POST {}  (any hub JWT; verify_jwt on)  ->  { submitted, stored, failed, waiting }
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { AwsClient } from "npm:aws4fetch@1.0.20";

const LTX = "https://api.ltx.io/v2/text-to-video";
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

type Job = {
  id: string;
  app: string;
  title: string;
  description: string | null;
  prompt: string;
  model: string;
  resolution: string;
  duration: number;
  fps: number;
  generate_audio: boolean;
  camera_motion: string | null;
  r2_key: string;
  category_id: string | null;
  icon_url: string | null;
  usd_per_second: number | null;
  status: string;
  ltx_id: string | null;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const key = Deno.env.get("LTX_API_KEY");
  if (!key) return json({ error: "LTX_API_KEY isn't set on the hub" }, 503);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const jobs = db.from("hub_ltx_jobs");
  const update = (id: string, v: Record<string, unknown>) =>
    db.from("hub_ltx_jobs").update({ ...v, updated_at: new Date().toISOString() }).eq("id", id);
  const ltx = (url: string, init: RequestInit = {}) =>
    fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, "content-type": "application/json", ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(30_000),
    });

  const { data } = await jobs.select("*").in("status", ["queued", "processing"]).order("created_at").limit(12);
  const out = { submitted: 0, stored: 0, failed: 0, waiting: 0 };

  for (const j of (data ?? []) as Job[]) {
    try {
      if (j.status === "queued") {
        const body: Record<string, unknown> = {
          prompt: j.prompt,
          model: j.model,
          duration: j.duration,
          resolution: j.resolution,
          fps: j.fps,
          generate_audio: j.generate_audio,
        };
        if (j.camera_motion) body.camera_motion = j.camera_motion;
        // The job id as the idempotency key: a retry never pays twice.
        const r = await ltx(LTX, { method: "POST", body: JSON.stringify(body), headers: { "Idempotency-Key": j.id } });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.id) {
          await update(j.id, { status: "failed", error: `LTX refused it (${r.status}): ${String(d?.error?.message ?? d?.message ?? "").slice(0, 200)}` });
          out.failed++;
          continue;
        }
        await update(j.id, { status: "processing", ltx_id: String(d.id) });
        out.submitted++;
        continue;
      }
      // Processing: is it done?
      const r = await ltx(`${LTX}/${encodeURIComponent(j.ltx_id ?? "")}`);
      const d = await r.json().catch(() => ({}));
      if (d.status === "failed" || r.status === 404) {
        await update(j.id, { status: "failed", error: String(d?.error?.message ?? `LTX status ${r.status}`).slice(0, 300) });
        out.failed++;
        continue;
      }
      if (d.status !== "completed" || !d.result?.video_url) {
        out.waiting++;
        continue;
      }
      // Download the MP4 and put it in OG VAULT's download storage.
      const video = await fetch(String(d.result.video_url), { signal: AbortSignal.timeout(90_000) });
      if (!video.ok) {
        out.waiting++;
        continue;
      }
      const bytes = new Uint8Array(await video.arrayBuffer());
      const { data: s } = await db
        .from("storage_settings")
        .select("bucket, account_id, access_key_id, secret_access_key, public_base_url, enabled")
        .eq("enabled", true)
        .limit(1)
        .maybeSingle();
      if (!s) throw new Error("no download storage set up");
      const r2 = new AwsClient({
        accessKeyId: s.access_key_id,
        secretAccessKey: s.secret_access_key,
        service: "s3",
        region: "auto",
      });
      const keyPath = j.r2_key.replace(/^\/+/, "");
      const put = await r2.fetch(`https://${s.account_id}.r2.cloudflarestorage.com/${s.bucket}/${keyPath}`, {
        method: "PUT",
        body: bytes,
        headers: { "Content-Type": "video/mp4" },
      });
      if (!put.ok) throw new Error(`storage refused the upload (${put.status})`);
      const publicUrl = `${String(s.public_base_url).replace(/\/+$/, "")}/${keyPath}`;
      // List it in its OG VAULT folder (staff only, like the other hub media).
      let appRowId: string | null = null;
      if (j.category_id) {
        const { data: row } = await db
          .from("apps")
          .insert({
            title: j.title,
            package_name: "",
            version: "1.0.0",
            build_number: 1,
            description: j.description ?? "",
            tier: "free",
            audiences: ["staff"],
            is_active: true,
            is_featured: false,
            category_id: j.category_id,
            icon_url: j.icon_url,
            screenshots: [],
            apk_url: publicUrl,
            file_size: `${(bytes.length / 1048576).toFixed(1)} MB`,
            sort_order: 1,
          })
          .select("id")
          .maybeSingle();
        appRowId = (row as { id?: string } | null)?.id ?? null;
      }
      const cost = j.usd_per_second != null ? Number((j.usd_per_second * j.duration).toFixed(2)) : null;
      await update(j.id, { status: "stored", public_url: publicUrl, app_row_id: appRowId, cost_usd: cost, error: null });
      console.log("[ogstreamz-ltx] stored", j.app, keyPath);
      out.stored++;
    } catch (e) {
      // Kept as is (still queued or processing) so the next call tries again; the reason is noted.
      await update(j.id, { error: (e as Error).message.slice(0, 300) });
      out.waiting++;
    }
  }
  return json(out);
});
