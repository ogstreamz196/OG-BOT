import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SAVAGE_PASS_COST } from "./savage-pass";

export const mySavagePass = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { savagePassUntil } = await import("./savage-pass.server");
    return { until: await savagePassUntil(supabaseAdmin, context.userId) };
  });

export const getSavagePass = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ageBand } = await import("./age.server");
    if ((await ageBand(supabaseAdmin, context.userId)) !== "adult")
      throw new Error("The Savage Pass isn't available on this account.");
    const { buySavagePass } = await import("./savage-pass.server");
    const res = await buySavagePass(supabaseAdmin, context.userId);
    if (!res.ok)
      throw new Error(
        res.reason === "not_enough"
          ? `Not enough O.G CA$H. The Savage Pass costs ${SAVAGE_PASS_COST}.`
          : "Couldn't take the O.G CA$H, try again.",
      );
    return { until: res.until };
  });
