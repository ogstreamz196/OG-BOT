import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cleanBirthday, recordFor } from "./age-mode";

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
