import { createHash } from "crypto";
import { passDays, passUntil, SAVAGE_PASS_COST } from "./savage-pass";

/** One reference per member per day. deduct_coins takes a UUID reference only once, so a double tap pays once. */
export function passRef(userId: string, day: string): string {
  const h = createHash("sha256").update(`savage-pass:${userId}:${day}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** When the member's pass runs out (ms), or null. Never throws. */
export async function savagePassUntil(
  admin: any,
  userId: string,
  now = Date.now(),
): Promise<number | null> {
  try {
    const { data } = await admin
      .from("coin_transactions")
      .select("created_at")
      .eq("user_id", userId)
      .eq("type", "generation")
      .in(
        "reference",
        passDays(now).map((d) => passRef(userId, d)),
      )
      .order("created_at", { ascending: false })
      .limit(1);
    return passUntil((data as { created_at: string }[] | null)?.[0]?.created_at, now);
  } catch {
    return null;
  }
}

export async function buySavagePass(
  admin: any,
  userId: string,
  now = Date.now(),
): Promise<{ ok: true; until: number } | { ok: false; reason: "not_enough" | "failed" }> {
  const running = await savagePassUntil(admin, userId, now);
  if (running) return { ok: true, until: running };
  const { error } = await admin.rpc("deduct_coins", {
    p_user: userId,
    p_amount: SAVAGE_PASS_COST,
    p_reference: passRef(userId, passDays(now)[0]),
  });
  if (error)
    return { ok: false, reason: /insufficient/i.test(error.message) ? "not_enough" : "failed" };
  return { ok: true, until: (await savagePassUntil(admin, userId, now)) ?? now };
}
