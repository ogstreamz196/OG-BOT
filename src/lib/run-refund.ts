/**
 * Giving back what one song run cost when that run has finally failed.
 *
 * A run can carry one charge: the edit fee ("edit:<song>:<start>") or the
 * sample fee ("sample:<song>:<start>"). Automatic retries are free, so the
 * charge only goes back once nothing will retry the song any more, and never
 * twice (a refund at submit time or a cancel counts too).
 *
 * supabase/functions/_shared/run-refund.ts is an identical copy for the edge
 * functions (a test checks they match).
 */

type Row = { reference: string | null; amount: number; created_at: string };

/**
 * The refund's reference for a charge. The same one the Stop button's refund
 * uses (cancel_song_generation), which skips a charge that already has it, so
 * failing and then stopping can't pay twice.
 */
export const failedRunRef = (chargeRef: string) => `cancel:${chargeRef}`;

/** What is still owed for the newest charge, or null when there's nothing to give back. Pure. */
export function owedForRun(
  songId: string,
  rows: Row[],
): { amount: number; reference: string } | null {
  const charge = rows
    .filter(
      (r) =>
        Number(r.amount) < 0 &&
        (r.reference?.startsWith(`edit:${songId}:`) ||
          r.reference?.startsWith(`sample:${songId}:`)),
    )
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  if (!charge?.reference) return null;
  const ref = charge.reference;
  const paidBack = rows.some(
    (r) =>
      Number(r.amount) > 0 &&
      (r.reference === failedRunRef(ref) ||
        // The reference used at first (#637).
        r.reference === `failed:${ref}` ||
        // Refunds made at submit time used the bare song id.
        (r.reference === songId && Date.parse(r.created_at) >= Date.parse(charge.created_at))),
  );
  return paidBack ? null : { amount: -Number(charge.amount), reference: failedRunRef(ref) };
}

/** Refunds a finally-failed run. Returns the amount given back; never throws. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- shared by two client versions
export async function refundFailedRun(admin: any, userId: string, songId: string): Promise<number> {
  try {
    const { data, error } = await admin
      .from("coin_transactions")
      .select("reference, amount, created_at")
      .eq("user_id", userId)
      .like("reference", `%${songId}%`)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const owed = owedForRun(songId, (data ?? []) as Row[]);
    if (!owed) return 0;
    const { error: refundError } = await admin.rpc("refund_generation_charge", {
      p_user: userId,
      p_amount: owed.amount,
      p_reference: owed.reference,
    });
    if (refundError) throw new Error(refundError.message);
    return owed.amount;
  } catch (e) {
    console.error("Failed-run refund didn't go through", songId, (e as Error).message);
    return 0;
  }
}
