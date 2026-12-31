// Shared Supabase client factories for edge functions.
// - adminClient(): service-role; RLS bypassed. Use only for trusted writes.
// - userClient(req): publishable key + caller bearer; RLS applies as the user.
// - requireUser(req): resolves the authenticated user or returns a 401 Response.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { jsonResponse } from "./cors.ts";
import { dbSchema, onHub } from "./db-schema.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLISHABLE = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!;

export function adminClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SERVICE_ROLE, { db: dbSchema(SUPABASE_URL) });
}

export function userClient(req: Request): SupabaseClient | null {
  const auth = req.headers.get("Authorization");
  if (!auth) return null;
  return createClient(SUPABASE_URL, PUBLISHABLE, {
    db: dbSchema(SUPABASE_URL),
    global: { headers: { Authorization: auth } },
  });
}

export async function requireUser(
  req: Request,
): Promise<{ user: { id: string }; error: null } | { user: null; error: Response }> {
  const client = userClient(req);
  if (!client) return { user: null, error: jsonResponse({ error: "Missing auth" }, 401) };
  const { data } = await client.auth.getUser();
  if (!data.user) return { user: null, error: jsonResponse({ error: "Unauthorized" }, 401) };
  // The hub's sign-in is shared by every app: being signed in there doesn't make someone an OG B0T member.
  if (onHub(SUPABASE_URL)) {
    const { data: member, error } = await adminClient().from("profiles").select("id").eq("id", data.user.id).maybeSingle();
    if (error) return { user: null, error: jsonResponse({ error: "Couldn't check your account. Try again." }, 503) };
    if (!member) return { user: null, error: jsonResponse({ error: "Open OG B0T once to finish joining, then try again." }, 403) };
  }
  return { user: data.user, error: null };
}

/**
 * Same as requireUser, but also accepts the trusted background worker, which
 * proves itself with the scheduler token and names the song owner. Lets an
 * unfinished song be completed on the server after the user's phone drops.
 */
export async function requireUserOrService(
  req: Request,
): Promise<{ user: { id: string }; error: null } | { user: null; error: Response }> {
  const token = req.headers.get("x-ogbot-retry-token");
  const ownerId = req.headers.get("x-og-user-id") ?? "";
  if (token && /^[0-9a-f-]{36}$/i.test(ownerId)) {
    const { data } = await adminClient().rpc("verify_song_retry_token", { p_token: token });
    if (data === true) return { user: { id: ownerId }, error: null };
    return { user: null, error: jsonResponse({ error: "Forbidden" }, 403) };
  }
  return requireUser(req);
}
