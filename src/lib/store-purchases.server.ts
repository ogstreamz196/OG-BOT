// Pays out what a member bought in the phone apps. The app is never trusted: RevenueCat is asked what
// this member bought, and each purchase is credited once (the coin ledger's reference is unique).
import {
  applyPackOverride,
  findCoinPackByBundleId,
  packOverrideKey,
  parsePackOverride,
} from "@/lib/coin-packs";
import { RC_PUBLIC_ANDROID_KEY } from "@/lib/revenuecat-keys";
import { planStorePurchases, proChange, type RcSubscriber } from "@/lib/store-purchases";
import { assignOgVipId, getAdminClient, log } from "@/lib/stripe-events.server";

export const MEMBER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StoreSync = { coinsAdded: number; pro: boolean };

async function fetchSubscriber(userId: string): Promise<RcSubscriber> {
  // The apps' public key is enough to read a customer. A secret key is used when one is set.
  const key = process.env.REVENUECAT_SECRET_KEY?.trim() || RC_PUBLIC_ANDROID_KEY;
  const res = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
    {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!res.ok) throw new Error(`RevenueCat answered ${res.status}`);
  return ((await res.json()) as { subscriber?: RcSubscriber }).subscriber ?? {};
}

export async function syncStorePurchasesFor(userId: string): Promise<StoreSync> {
  if (!MEMBER_ID.test(userId)) throw new Error("Unknown member");
  const plan = planStorePurchases(await fetchSubscriber(userId));

  const db = (await getAdminClient()) as any;

  let coinsAdded = 0;
  for (const { reference, bundleId } of plan.coins) {
    const base = findCoinPackByBundleId(bundleId)!;
    // The pack as the store page shows it (the Boss can change what's in a pack).
    const { data: row } = await db
      .from("site_content")
      .select("value")
      .eq("key", packOverrideKey(bundleId))
      .maybeSingle();
    const { coins } = applyPackOverride(base, parsePackOverride(row?.value));
    const { data, error } = await db.rpc("credit_coin_transaction", {
      _user_id: userId,
      _amount: coins,
      // The ledger's one type for bought coins, whichever way they were paid for.
      _type: "stripe_purchase",
      _reference: reference,
    });
    if (error) throw new Error(`O.G CA$H credit failed: ${error.message}`);
    if (data?.credited) {
      coinsAdded += coins;
      log("info", "app purchase credited", { userId, reference, coins });
    }
  }

  const { data: role, error: roleError } = await db
    .from("user_roles")
    .select("expires_at")
    .eq("user_id", userId)
    .eq("role", "vip")
    .maybeSingle();
  if (roleError) throw new Error(roleError.message);
  const change = proChange(plan, role ? { expiresAt: role.expires_at } : null);
  if (change) {
    const { error } =
      "set" in change
        ? await db
            .from("user_roles")
            .upsert(
              { user_id: userId, role: "vip", expires_at: change.set },
              { onConflict: "user_id,role" },
            )
        : await db.from("user_roles").delete().eq("user_id", userId).eq("role", "vip");
    if (error) throw new Error(`PRO update failed: ${error.message}`);
    log("info", "app PRO updated", { userId, ...change });
    if ("set" in change && plan.pro?.yearly) await assignOgVipId(userId, { source: "app store" });
  }
  return { coinsAdded, pro: !!plan.pro };
}
