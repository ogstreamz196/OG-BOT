// ogbot-logo-3d: turns the OG B0T logo into a 3D model with Meshy. The Meshy key (MESHY_API_KEY) stays in
// the hub's secrets. Two steps, because Meshy takes minutes and an Edge Function call can't wait that long:
//   { action: "start", image_url? | image_base64?, mime? }  -> { task_id }
//   { action: "finish", task_id }  -> { status } while Meshy works, then { status: "SUCCEEDED", url } once the
//                                    GLB is stored in the public bucket "ogbot-brand" as logo-3d.glb
// Callers must hold a hub server key (the same check as ogstreamz-ai). Never returns, logs or stores the key.

const env = (k: string) => Deno.env.get(k)?.trim() || "";
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const MESHY = "https://api.meshy.ai/openapi/v1/image-to-3d";
const BUCKET = "ogbot-brand";
const FILE = "logo-3d.glb";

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

async function ensureBucket() {
  const base = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
  }).catch(() => null);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  if (!(await isHubServer(req))) return reply({ error: "not allowed" }, 401);
  const meshyKey = env("MESHY_API_KEY");
  if (!meshyKey) return reply({ error: "Meshy isn't set up in the hub" }, 503);
  let b: { action?: string; task_id?: string; image_url?: string; image_base64?: string; mime?: string };
  try {
    b = await req.json();
  } catch {
    return reply({ error: "bad body" }, 400);
  }
  const auth = { Authorization: `Bearer ${meshyKey}`, "Content-Type": "application/json" };

  if (b.action === "start") {
    let image = b.image_url ?? "";
    if (!image && b.image_base64) {
      if (b.image_base64.length > 8_000_000) return reply({ error: "image too large" }, 400);
      image = `data:${b.mime === "image/png" ? "image/png" : "image/webp"};base64,${b.image_base64}`;
    }
    if (!/^https:\/\//.test(image) && !image.startsWith("data:image/")) return reply({ error: "no image" }, 400);
    const res = await fetch(MESHY, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ image_url: image, enable_pbr: true, should_texture: true }),
      signal: AbortSignal.timeout(30_000),
    });
    const j = (await res.json().catch(() => null)) as { result?: string; message?: string } | null;
    if (!res.ok || !j?.result) return reply({ error: "Meshy didn't start the task", status: res.status }, 502);
    return reply({ task_id: j.result });
  }

  if (b.action === "finish") {
    const id = String(b.task_id ?? "");
    if (!/^[A-Za-z0-9-]{6,80}$/.test(id)) return reply({ error: "bad task id" }, 400);
    const res = await fetch(`${MESHY}/${id}`, { headers: auth, signal: AbortSignal.timeout(20_000) });
    const j = (await res.json().catch(() => null)) as {
      status?: string;
      model_urls?: { glb?: string };
      task_error?: { message?: string };
    } | null;
    if (!res.ok || !j?.status) return reply({ error: "Meshy didn't answer", status: res.status }, 502);
    if (j.status !== "SUCCEEDED") {
      return reply({ status: j.status, progress: null, error: j.task_error?.message ?? null });
    }
    const glb = j.model_urls?.glb;
    if (!glb) return reply({ error: "no GLB in the result" }, 502);
    const file = await fetch(glb, { signal: AbortSignal.timeout(60_000) });
    if (!file.ok) return reply({ error: "couldn't download the GLB" }, 502);
    const bytes = new Uint8Array(await file.arrayBuffer());
    await ensureBucket();
    const base = env("SUPABASE_URL");
    const skey = env("SUPABASE_SERVICE_ROLE_KEY");
    const up = await fetch(`${base}/storage/v1/object/${BUCKET}/${FILE}`, {
      method: "POST",
      headers: { apikey: skey, Authorization: `Bearer ${skey}`, "Content-Type": "model/gltf-binary", "x-upsert": "true" },
      body: bytes,
      signal: AbortSignal.timeout(60_000),
    });
    if (!up.ok) return reply({ error: "couldn't store the GLB", status: up.status }, 502);
    return reply({ status: "SUCCEEDED", url: `${base}/storage/v1/object/public/${BUCKET}/${FILE}` });
  }

  return reply({ error: "action must be start or finish" }, 400);
});
