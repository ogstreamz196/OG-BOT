import { adminClient } from "./clients.ts";
import { onHub } from "./db-schema.ts";

let kept = "";
/**
 * What song links and Suno callbacks are signed with, the same on the site (src/lib/link-secret.server.ts). On Lovable
 * it's the service key; on the hub the site and these functions may hold different ones, so it's OG B0T's own secret.
 */
export async function linkSecret(): Promise<string> {
  if (!onHub(Deno.env.get("SUPABASE_URL") ?? "")) return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (kept) return kept;
  const { data, error } = await adminClient().from("song_retry_scheduler").select("token").eq("singleton", true).maybeSingle();
  if (error || !data?.token) throw new Error("The signing secret couldn't be read");
  return (kept = `link:${data.token}`);
}
