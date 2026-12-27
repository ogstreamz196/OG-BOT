/**
 * Leaving Lovable, step 4: on the OGSTREAMZ hub (VITE_DB_SCHEMA=og_bot, the Intel build) Google sign-in is the hub's
 * own, not Lovable's broker. On Lovable Cloud (schema `public`, today's live site) nothing changes. New accounts get
 * their profile from bootstrapUser, as today. Login emails there are Supabase's own (SMTP set in its dashboard).
 */
import { supabase } from "./client";
import { schemaName } from "./db-schema";

export const onHub = () => (schemaName() as string) !== "public";

export async function signInOnHub(
  provider: "google",
  redirectTo: string,
): Promise<{ error?: Error; redirected: boolean }> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, queryParams: { prompt: "select_account" } },
  });
  return error ? { error, redirected: false } : { redirected: true };
}
