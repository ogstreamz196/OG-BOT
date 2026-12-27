import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanBirthday, recordFor } from "./age-mode";

/**
 * A visitor's birthday screen. Nothing is kept: the group goes back to their device, with a signed pass when they're
 * an adult, which the Battle Zone's public pages check (guest-age.server.ts).
 */
export const setGuestAge = createServerFn({ method: "POST" })
  .validator((v: { y: number; m: number; d: number; guestId: string }) => {
    const b = cleanBirthday(Number(v?.y), Number(v?.m), Number(v?.d));
    if (!b) throw new Error("That date doesn't look right.");
    const guestId = String(v?.guestId ?? "");
    if (!/^[A-Za-z0-9-]{16,64}$/.test(guestId)) throw new Error("Invalid guest id");
    return { ...b, guestId };
  })
  .handler(async ({ data }) => {
    const record = recordFor(data);
    if (!("adult" in record)) return { record, pass: null };
    const { guestPass } = await import("./guest-age.server");
    return { record, pass: guestPass(data.guestId) };
  });

/** The birthday screen: works out the age group, saves that and forgets the date. Can't be changed afterwards. */
export const setMyAge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: { y: number; m: number; d: number }) => {
    const b = cleanBirthday(Number(v?.y), Number(v?.m), Number(v?.d));
    if (!b) throw new Error("That date doesn't look right.");
    return b;
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { saveAge } = await import("./age.server");
    return { result: await saveAge(supabaseAdmin, context.userId, recordFor(data)) };
  });
