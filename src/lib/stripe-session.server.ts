// What a finished Stripe payment is filed under. The live/test label always comes from Stripe's own record
// of the payment, never from the browser, so one payment has one reference on every path.
import { type StripeEnv } from "./stripe.server";
import { serverStripeEnv } from "./vip-promo.server";

type SessionLike = { id: string; livemode?: boolean | null };

/** The kind of payments this site takes. The browser's word is only used when the site has no key set. */
export function siteStripeEnv(requested: unknown): StripeEnv {
  if (requested !== "sandbox" && requested !== "live") throw new Error("Invalid environment");
  return serverStripeEnv() ?? requested;
}

/** Live or test, from Stripe's own record (`livemode`, or the session id's prefix). */
export function sessionEnv(session: SessionLike): StripeEnv {
  if (typeof session.livemode === "boolean") return session.livemode ? "live" : "sandbox";
  if (/^cs_live_/.test(session.id)) return "live";
  if (/^cs_test_/.test(session.id)) return "sandbox";
  throw new Error("Could not tell what kind of payment this is");
}

/** A test payment never counts on a site that takes real cards. */
export function countsOnThisSite(session: SessionLike): boolean {
  return !(serverStripeEnv() === "live" && sessionEnv(session) === "sandbox");
}

/**
 * The reference a coin purchase is filed under: the one it already has in the ledger (some early purchases
 * carry the other label), otherwise the one for its real kind. Throws when the ledger can't be read, so
 * nothing is credited on a guess.
 */
export async function purchaseReference(
  admin: any,
  sessionId: string,
  env: StripeEnv,
): Promise<string> {
  const own = `stripe:${env}:${sessionId}`;
  const other = `stripe:${env === "live" ? "sandbox" : "live"}:${sessionId}`;
  const { data, error } = await admin
    .from("coin_transactions")
    .select("reference")
    .eq("type", "stripe_purchase")
    .in("reference", [own, other]);
  if (error) throw new Error(`Purchase lookup failed: ${error.message}`);
  const found = ((data ?? []) as { reference: string }[]).map((r) => r.reference);
  if (found.includes(own)) return own;
  return found.includes(other) ? other : own;
}

/** Is the plan this checkout started still running? An old receipt must not bring PRO back. */
export async function planStillRunning(
  stripe: { subscriptions: { retrieve: (id: string) => Promise<{ status?: string }> } },
  session: { subscription?: unknown },
): Promise<boolean> {
  const sub = session.subscription as string | { id?: string } | null | undefined;
  const id = typeof sub === "string" ? sub : sub?.id;
  if (!id) return false;
  const { status } = await stripe.subscriptions.retrieve(id);
  return status === "active" || status === "trialing" || status === "past_due";
}
