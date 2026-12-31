import { schemaName } from "@/integrations/supabase/db-schema";

let kept = "";
/**
 * What song links and Suno callbacks are signed with, the same as supabase/functions/_shared/link-secret.ts. On Lovable
 * it's the service key; on the hub the site and its functions may hold different ones, so it's OG B0T's own secret.
 */
export async function linkSecret(): Promise<string | null> {
  if ((schemaName() as string) !== "og_bot") return process.env.SUPABASE_SERVICE_ROLE_KEY ?? null;
  if (kept) return kept;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (supabaseAdmin as any).from("song_retry_scheduler").select("token").eq("singleton", true).maybeSingle();
  if (!data?.token) return null;
  return (kept = `link:${data.token}`);
}
