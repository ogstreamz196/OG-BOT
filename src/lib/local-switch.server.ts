// The Boss's switch for their own AI (2026-12-28: "allow my ai to continue taking over my sites including ogbot for now . let me
// make a toggle in my messenger so i can control it"). On until they turn it off. It decides whether the Intel may answer
// members; the Boss's own chat may always use it. The online models take over the moment it's off, busy or slow.
import { cached, forgetCached } from "./server-cache";

export const LOCAL_SWITCH_KEY = "ai.local_for_members";
const CACHE = "local-ai-switch";

type Admin = { from: (t: string) => any };

/** Straight from the site's settings. Throws when they can't be read. */
export async function readLocalSwitch(admin: Admin): Promise<boolean> {
  const { data, error } = await admin
    .from("site_content")
    .select("key, value")
    .in("key", [LOCAL_SWITCH_KEY]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { key: string; value: string }[];
  return rows.find((r) => r.key === LOCAL_SWITCH_KEY)?.value !== "off";
}

export async function saveLocalSwitch(admin: Admin, on: boolean, by: string): Promise<void> {
  const { error } = await admin.from("site_content").upsert(
    [
      {
        key: LOCAL_SWITCH_KEY,
        value: on ? "on" : "off",
        updated_by: by,
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: "key" },
  );
  if (error) throw new Error(error.message);
  forgetCached(CACHE);
}

/** May the Intel answer members right now? A minute old at most. If the switch can't be read, no: they're answered online. */
export async function localForMembers(): Promise<boolean> {
  return cached(CACHE, 60_000, async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return readLocalSwitch(supabaseAdmin as never);
  }).catch(() => false);
}
