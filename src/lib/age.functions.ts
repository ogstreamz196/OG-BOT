import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pickedRecord } from "./age-mode";

function cleanPick(v: { adult?: unknown } | null | undefined): boolean {
  if (typeof v?.adult !== "boolean") throw new Error("Reload the page and try again.");
  return v.adult;
}

/**
 * A visitor's one-tap answer. Nothing is kept: it goes back to their device, with a signed pass when they say they're
 * 18 or over, which the 0G F0RUM's public pages check (guest-age.server.ts).
 */
export const setGuestAge = createServerFn({ method: "POST" })
  .validator((v: { adult: boolean; guestId: string }) => {
    const adult = cleanPick(v);
    const guestId = String(v?.guestId ?? "");
    if (!/^[A-Za-z0-9-]{16,64}$/.test(guestId)) throw new Error("Invalid guest id");
    return { adult, guestId };
  })
  .handler(async ({ data }) => {
    const record = pickedRecord(data.adult);
    if (!data.adult) return { record, pass: null };
    const { guestPass } = await import("./guest-age.server");
    return { record, pass: guestPass(data.guestId) };
  });

/** A member's one-tap answer. Can't be changed until it runs out (under 18, five years). */
export const setMyAge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: { adult: boolean }) => ({ adult: cleanPick(v) }))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { saveAge } = await import("./age.server");
    return { result: await saveAge(supabaseAdmin, context.userId, pickedRecord(data.adult)) };
  });
