// The owner's own finished songs, for OFFLINE FORGE (offline.ogbot.co.uk) to make music videos from.
// The Forge has its own sign-in, so its token is checked with the Forge's own auth server: only a
// confirmed Google sign-in of one of the owner's accounts gets in. Read only; no email is ever returned.
import { OWNERS } from "./owners.server";

const FORGE = "https://hukxeaewihywbkstkgyf.supabase.co";
const FORGE_KEY = "sb_publishable_bODYUbyzyXONVaERogULBw_-_6nfdrq"; // public by design
const ORIGINS = /^(https:\/\/offline\.ogbot\.co\.uk|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
export const LINK_SECONDS = 3600;

export type ForgeSong = {
  id: string;
  title: string;
  seconds: number | null;
  lyrics: string;
  made: string;
  url: string;
};

export function forgeHeaders(request: Request): Headers {
  const h = new Headers({
    "content-type": "application/json",
    "cache-control": "no-store",
    vary: "Origin",
  });
  const origin = request.headers.get("origin") ?? "";
  if (ORIGINS.test(origin)) {
    h.set("access-control-allow-origin", origin);
    h.set("access-control-allow-headers", "authorization, content-type");
    h.set("access-control-allow-methods", "GET, POST, OPTIONS");
  }
  return h;
}

/** Is this Forge token the owner's? "down" when the Forge's sign-in can't be reached. */
export async function forgeOwner(
  token: string,
  get = fetch,
  owners: readonly string[] = OWNERS,
): Promise<boolean | "down"> {
  if (!token) return false;
  try {
    const r = await get(`${FORGE}/auth/v1/user`, {
      headers: { apikey: FORGE_KEY, authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status >= 500) return "down";
    if (!r.ok) return false;
    const u = (await r.json()) as {
      email?: string;
      email_confirmed_at?: string;
      app_metadata?: { providers?: string[] };
    };
    if (
      !u.email_confirmed_at ||
      !u.app_metadata?.providers?.includes("google") ||
      !owners.includes(String(u.email ?? "").toLowerCase())
    )
      return false;
    // The right account isn't enough: a new device needs the owner's one-time code first (the Forge's hub/og-devices).
    const d = await get(`${FORGE}/rest/v1/rpc/is_dev`, {
      method: "POST",
      headers: {
        apikey: FORGE_KEY,
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: "{}",
      signal: AbortSignal.timeout(10_000),
    });
    if (d.status >= 500) return "down";
    return d.ok && (await d.json()) === true;
  } catch {
    return "down";
  }
}

export async function answerForgeSongs(
  request: Request,
  load: () => Promise<ForgeSong[]> = ownerSongs,
  get = fetch,
): Promise<Response> {
  const headers = forgeHeaders(request);
  const say = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const owner = await forgeOwner(token, get);
  if (owner === "down") return say({ error: "Couldn't check your sign-in. Try again." }, 502);
  if (!owner) return say({ error: "Sign in to the Forge with your OGSTREAMZ account." }, 401);
  try {
    return say({ songs: await load() });
  } catch (e) {
    console.error("[forge-songs]", e instanceof Error ? e.message : e);
    return say({ error: "Your songs couldn't be read. Try again." }, 500);
  }
}

async function ownerSongs(): Promise<ForgeSong[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { fullSongUrls } = await import("./song-audio.server");
  const who = await supabaseAdmin.from("profiles").select("id").in("email", OWNERS);
  if (who.error) throw new Error(who.error.message);
  const ids = (who.data ?? []).map((p) => p.id);
  if (!ids.length) return [];
  const { data, error } = await supabaseAdmin
    .from("songs")
    .select("id, title, lyrics, duration_seconds, created_at, audio_path, drive_audio_id")
    .in("user_id", ids)
    .or("audio_path.not.is.null,drive_audio_id.not.is.null")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const urls = await fullSongUrls(supabaseAdmin, rows, LINK_SECONDS);
  return rows.flatMap((s) => {
    const url = urls.get(s.id);
    return url
      ? [
          {
            id: s.id,
            title: s.title?.trim() || "Untitled",
            seconds: s.duration_seconds,
            lyrics: (s.lyrics ?? "").slice(0, 6000),
            made: s.created_at,
            url,
          },
        ]
      : [];
  });
}
