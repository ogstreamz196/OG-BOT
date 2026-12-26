import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { StoreSync } from "@/lib/store-purchases.server";

/** Credit anything the signed-in member bought in a phone app. Safe to call as often as you like. */
export const syncStorePurchases = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<StoreSync> => {
    const { syncStorePurchasesFor } = await import("@/lib/store-purchases.server");
    return syncStorePurchasesFor(context.userId);
  });
