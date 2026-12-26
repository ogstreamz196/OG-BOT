// What a member bought in the phone apps (Google Play / App Store, through RevenueCat), worked out from
// RevenueCat's own record of them. Pure, so it's tested without a network: store-purchases.server.ts
// fetches the record and pays it out.
import { findCoinPackByBundleId, isVipBundle } from "@/lib/coin-packs";

/** The part of RevenueCat's GET /v1/subscribers/{member} we use. */
export type RcSubscriber = {
  non_subscriptions?: Record<string, { id?: string; store_transaction_id?: string }[]>;
  subscriptions?: Record<
    string,
    {
      expires_date?: string | null;
      grace_period_expires_date?: string | null;
      refunded_at?: string | null;
      product_plan_identifier?: string | null;
    }
  >;
};

export type StorePlan = {
  /** Coin packs to credit. The database pays each reference once, however often this runs. */
  coins: { reference: string; bundleId: string }[];
  /** PRO that is running now (the latest end date), or null. */
  pro: { until: string; yearly: boolean } | null;
  /** End dates of refunded PRO plans: PRO that ends exactly then came from that plan. */
  refundedUntil: string[];
};

/** Google adds the base plan after a colon ("og_vip_monthly:monthly"). */
export const baseProductId = (id: string) => id.split(":")[0];

const time = (v: string | null | undefined) => {
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : 0;
};

export function planStorePurchases(
  sub: RcSubscriber | null | undefined,
  now = Date.now(),
): StorePlan {
  const coins: StorePlan["coins"] = [];
  for (const [product, bought] of Object.entries(sub?.non_subscriptions ?? {})) {
    const pack = findCoinPackByBundleId(baseProductId(product));
    if (!pack) continue;
    for (const p of bought ?? []) {
      const id = p.id || p.store_transaction_id;
      if (id) coins.push({ reference: `rc:${id}`, bundleId: pack.bundleId });
    }
  }

  let end = 0;
  let yearly = false;
  const refundedUntil: string[] = [];
  for (const [product, s] of Object.entries(sub?.subscriptions ?? {})) {
    const id = baseProductId(product);
    if (!isVipBundle(id)) continue;
    // A failed renewal keeps PRO until the store's grace period is over.
    const until = Math.max(time(s.expires_date), time(s.grace_period_expires_date));
    if (!until) continue;
    if (s.refunded_at) {
      refundedUntil.push(new Date(until).toISOString());
      continue;
    }
    if (until <= now) continue;
    end = Math.max(end, until);
    if (/year/i.test(id)) yearly = true;
  }
  return { coins, pro: end ? { until: new Date(end).toISOString(), yearly } : null, refundedUntil };
}

/**
 * What to do with a member's PRO. `current` is their role row: null when they have none, and an end date
 * of null when it doesn't run out (given by the Boss, or a card plan that Stripe keeps): never touched here.
 */
export function proChange(
  plan: Pick<StorePlan, "pro" | "refundedUntil">,
  current: { expiresAt: string | null } | null,
): { set: string } | { remove: true } | null {
  if (current && current.expiresAt === null) return null;
  const has = time(current?.expiresAt);
  if (plan.pro) return time(plan.pro.until) > has ? { set: plan.pro.until } : null;
  return has && plan.refundedUntil.some((r) => time(r) === has) ? { remove: true } : null;
}
