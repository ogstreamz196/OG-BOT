import { DISS_TRACK_COST } from "./diss-ambush";
import type { supabaseAdmin as client } from "@/integrations/supabase/client.server";

// Both entry points use generation debits. Key by payer + original reference,
// even when the same charge reaches both endpoints. Keep old refunds final.
export function refundRefs(user: string, reference: string) {
  return [
    `cash_refund:${user}:${reference}`,
    `diss_refund:${reference}`,
    `ogcash-refund:${reference}`,
  ];
}

type Credit = (
  name: string,
  args: Record<string, unknown>,
) => Promise<{
  data: unknown;
  error: { code?: string; message: string } | null;
}>;

export async function creditRefund(rpc: Credit, user: string, amount: number, reference: string) {
  // coin_tx_lyric_video_unique is global by reference. The RPC inserts
  // before changing the balance, so the losing transaction cannot pay.
  const { data, error } = await rpc("credit_coin_transaction", {
    _user_id: user,
    _amount: amount,
    _type: "lyric_video_unlock",
    _reference: refundRefs(user, reference)[0],
  });
  if (error?.code === "23505" && error.message.includes("coin_tx_lyric_video_unique"))
    return { refunded: false };
  const result = data as { credited?: boolean; balance?: number } | null;
  if (error || result?.credited !== true) throw new Error("Refund failed — message support.");
  return { refunded: true, balance: result.balance };
}

export async function refundDissCharge(
  supabaseAdmin: typeof client,
  user: string,
  reference: string,
) {
  const { data: rows, error } = await supabaseAdmin
    .from("coin_transactions")
    .select("reference, amount, type")
    .eq("user_id", user)
    .in("reference", [reference, ...refundRefs(user, reference)]);
  if (error) throw new Error("Refund check failed — try again.");
  if (
    rows?.length !== 1 ||
    rows[0].reference !== reference ||
    rows[0].type !== "generation" ||
    rows[0].amount !== -DISS_TRACK_COST
  )
    return { refunded: false };
  const { refunded } = await creditRefund(
    supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as Credit,
    user,
    DISS_TRACK_COST,
    reference,
  );
  return { refunded };
}
