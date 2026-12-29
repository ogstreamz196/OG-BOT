import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DISS_TRACK_COST } from "@/lib/diss-ambush";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Rpc = (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

/** Charge the diss-track price once per attempt id (atomic, idempotent). */
export const chargeDissTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { attemptId: string }) => {
    if (!d || !UUID_RE.test(String(d.attemptId))) throw new Error("Bad attempt id");
    return { attemptId: String(d.attemptId) };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("coin_balance")
      .eq("id", context.userId)
      .maybeSingle();
    if (Number(prof?.coin_balance ?? 0) < DISS_TRACK_COST)
      throw new Error(`Not enough O.G CA$H — a diss track costs ${DISS_TRACK_COST}.`);
    const { error } = await (supabaseAdmin.rpc as unknown as Rpc)("deduct_coins", {
      p_user: context.userId,
      p_amount: DISS_TRACK_COST,
      p_reference: data.attemptId,
    });
    if (error)
      throw new Error(
        /insufficient/i.test(error.message)
          ? "Not enough O.G CA$H."
          : "Couldn't take the O.G CA$H, try again.",
      );
    return { ok: true };
  });

/** Give the coins back if the track never started. Only refunds a real, un-refunded charge. */
export const refundDissTrack = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { attemptId: string }) => {
    if (!d || !UUID_RE.test(String(d.attemptId))) throw new Error("Bad attempt id");
    return { attemptId: String(d.attemptId) };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { refundDissCharge } = await import("./cash-refund.server");
    return refundDissCharge(supabaseAdmin, context.userId, data.attemptId);
  });
