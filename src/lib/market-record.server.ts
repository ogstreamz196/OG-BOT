// Reads and writes the per-market, per-session records (market-record.ts). Server only. Never throws.
import { parseRecords, RECORDS_KEY, type Records } from "./market-record";

type Admin = any;
let cache: { exp: number; value: Records | null } | null = null;

/** The PC's latest records (cached a minute), or null when missing or stale. */
export async function loadRecords(): Promise<Records | null> {
  if (cache && cache.exp > Date.now()) return cache.value;
  let value: Records | null = null;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("site_content")
      .select("value")
      .eq("key", RECORDS_KEY)
      .maybeSingle();
    value = parseRecords((data as { value?: string } | null)?.value ?? null);
  } catch {
    value = null;
  }
  cache = { exp: Date.now() + 60_000, value };
  return value;
}

export async function saveRecords(admin: Admin, recs: Records): Promise<void> {
  await admin
    .from("site_content")
    .upsert(
      { key: RECORDS_KEY, value: JSON.stringify(recs), updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
  cache = { exp: Date.now() + 60_000, value: recs };
}
