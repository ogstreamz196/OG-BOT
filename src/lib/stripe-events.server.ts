// What OG B0T does with each Stripe event (coins, PRO, store items, track
// unlocks, refunds, Ledgerly), shared by the direct Stripe webhook
// (/api/public/payments/webhook) and the OGSTREAMZ hub collector
// (stripe-hub-events.server.ts), so both paths handle an event the same way
// and the idempotency table (stripe_webhook_events) stops it running twice.
import type { StripeEnv } from "@/lib/stripe.server";
import { purchaseReference } from "@/lib/stripe-session.server";
import { findCoinPackByBundleId, isVipBundle } from "@/lib/coin-packs";

export async function getAdminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// ─── structured logging ────────────────────────────────────────────────────
export function log(
  level: "info" | "warn" | "error",
  msg: string,
  ctx: Record<string, unknown> = {},
) {
  const line = { ts: new Date().toISOString(), level, scope: "payments.webhook", msg, ...ctx };
  if (level === "error") console.error(JSON.stringify(line));
  else if (level === "warn") console.warn(JSON.stringify(line));
  else console.log(JSON.stringify(line));
}

// ─── whose event is it ─────────────────────────────────────────────────────
/**
 * Every OGSTREAMZ app shares one Stripe account, so the direct webhook gets
 * their events too. Returns the other app's name when an object is labelled
 * for one (metadata.app, or an invoice's subscription metadata: the same
 * order as the hub's ogstreamz-stripe-webhook), else null. No label counts as
 * OG B0T's: its older purchases have none.
 */
export function otherAppOf(object: any): string | null {
  const app =
    object?.metadata?.app ||
    object?.subscription_details?.metadata?.app ||
    object?.parent?.subscription_details?.metadata?.app;
  return app && app !== "og_bot" ? String(app) : null;
}

// ─── idempotency ───────────────────────────────────────────────────────────
/**
 * Returns true if this event has been seen before (already processed).
 * Inserts a row otherwise — using the unique PK on event_id, parallel
 * deliveries race safely (one insert wins, the other returns "already seen").
 */
export async function alreadyProcessed(
  eventId: string,
  eventType: string,
  env: StripeEnv,
  summary: Record<string, unknown>,
): Promise<boolean> {
  const supabase = await getAdminClient();
  const { error } = await supabase.from("stripe_webhook_events").insert({
    event_id: eventId,
    event_type: eventType,
    environment: env,
    payload_summary: summary as never,
  });
  if (!error) return false;
  // 23505 unique_violation = duplicate delivery
  const code = (error as { code?: string }).code;
  if (code === "23505") {
    log("info", "duplicate event ignored", { eventId, eventType, env });
    return true;
  }
  // Unknown insert failure — log and fall through to processing so we don't
  // silently drop legitimate events. Stripe will retry on a non-200 anyway.
  log("error", "idempotency insert failed", { eventId, error: String(error.message ?? error) });
  return false;
}

// Leaders earn cashback only on coins their friends spend (see
// pay_referral_cashback in the database), never on card payments, so no
// referral reward is paid from this webhook.

// ─── coin crediting (one-off purchases) ────────────────────────────────────
async function creditCoinsForSession(session: any, env: StripeEnv) {
  const meta = (session?.metadata ?? {}) as Record<string, string | undefined>;
  const userId = meta.userId;
  const bundleId = meta.bundleId;
  const coinsRaw = meta.coins;

  if (!userId || !bundleId) {
    log("warn", "missing userId/bundleId in session metadata", { sessionId: session?.id });
    return;
  }

  const metaCoins = coinsRaw ? Number(coinsRaw) : 0;
  const pack = findCoinPackByBundleId(bundleId);
  const coins = Number.isFinite(metaCoins) && metaCoins > 0 ? metaCoins : (pack?.coins ?? 0);
  if (!coins || coins <= 0) {
    log("warn", "unknown bundle or zero O.G CA$H", { bundleId });
    return;
  }

  if (
    session?.payment_status &&
    session.payment_status !== "paid" &&
    session.payment_status !== "no_payment_required"
  ) {
    log("info", "ignoring unpaid session", {
      sessionId: session.id,
      status: session.payment_status,
    });
    return;
  }

  const supabase = await getAdminClient();
  const sessionId: string = session?.id ?? "unknown_session";
  const reference = await purchaseReference(supabase, sessionId, env);

  // Atomic + idempotent: the DB helper inserts the Stripe ledger row and only
  // the caller that wins that insert increments the wallet. This prevents both
  // lost credits and double credits when the return-page reconcile races the
  // Stripe webhook.
  const { data: result, error: creditErr } = await (supabase as any).rpc(
    "credit_coin_transaction",
    {
      _user_id: userId,
      _amount: coins,
      _type: "stripe_purchase",
      _reference: reference,
    },
  );
  if (creditErr) {
    log("error", "O.G CA$H credit failed", { userId, reference, err: creditErr.message });
    // Throw so the webhook releases its idempotency marker and answers non-2xx;
    // Stripe then retries and the idempotent credit runs again.
    throw new Error(`O.G CA$H credit failed: ${creditErr.message}`);
  }

  const credited = Boolean((result as { credited?: boolean } | null)?.credited);
  const newBalance = Number((result as { balance?: number } | null)?.balance ?? 0);
  if (credited) log("info", "O.G CA$H credited", { userId, coins, reference, newBalance });
  // Bought from Telegram: OG B0T confirms it there (never blocks the credit).
  if (credited && meta.source === "telegram") {
    try {
      const { confirmTelegramCoins } = await import("@/lib/telegram-coins.server");
      await confirmTelegramCoins(supabase as never, userId, coins, newBalance);
    } catch (e) {
      log("warn", "telegram O.G CA$H confirmation failed", { userId, err: String(e) });
    }
  } else log("info", "O.G CA$H already credited", { userId, coins, reference, newBalance });
}

// ─── VIP role + subscription mirror ────────────────────────────────────────
async function grantVipRole(userId: string, ctx: Record<string, unknown>) {
  const supabase = await getAdminClient();
  const { error } = await supabase
    .from("user_roles")
    .upsert({ user_id: userId, role: "vip" }, { onConflict: "user_id,role" });
  if (error) log("error", "VIP grant failed", { userId, err: error.message, ...ctx });
  else log("info", "VIP granted", { userId, ...ctx });
}

/** True when a plan stopped because its paid time was used up, not because of a refund or an early cancel. */
export function planRanOut(subscription: any, now = Date.now()) {
  const end =
    subscription?.items?.data?.[0]?.current_period_end ?? subscription?.current_period_end;
  return typeof end === "number" && now >= end * 1000 - 3_600_000;
}

async function revokeVipRole(userId: string, ctx: Record<string, unknown>, ranOut = false) {
  const supabase = await getAdminClient();
  let q = supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "vip");
  // The Boss renewed them by hand before the plan ran out: his later date stands.
  if (ranOut) q = q.or(`expires_at.is.null,expires_at.lte.${new Date().toISOString()}`);
  const { error } = await q;
  if (error) log("error", "VIP revoke failed", { userId, err: error.message, ...ctx });
  else log("info", "VIP revoked", { userId, ...ctx });
}

async function upsertSubscriptionRow(subscription: any, env: StripeEnv) {
  const meta = (subscription?.metadata ?? {}) as Record<string, string | undefined>;
  const userId = meta.userId;
  if (!userId) {
    log("warn", "subscription event missing userId metadata", { subId: subscription?.id });
    return null;
  }
  const item = subscription.items?.data?.[0];
  const priceId =
    item?.price?.lookup_key ||
    item?.price?.metadata?.lovable_external_id ||
    item?.price?.id ||
    null;
  const productId = item?.price?.product ?? null;
  const periodStart = item?.current_period_start ?? subscription.current_period_start;
  const periodEnd = item?.current_period_end ?? subscription.current_period_end;

  const supabase = await getAdminClient();
  const { error } = await supabase.from("subscriptions").upsert(
    {
      user_id: userId,
      stripe_subscription_id: subscription.id,
      stripe_customer_id: subscription.customer,
      product_id: productId,
      price_id: priceId,
      status: subscription.status,
      current_period_start: periodStart ? new Date(periodStart * 1000).toISOString() : null,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      cancel_at_period_end: subscription.cancel_at_period_end ?? false,
      environment: env,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_subscription_id" },
  );
  if (error)
    log("error", "subscription upsert failed", { subId: subscription.id, err: error.message });
  return userId;
}

export async function assignOgVipId(userId: string, ctx: Record<string, unknown>) {
  const supabase = await getAdminClient();
  const { data, error } = await (supabase as any).rpc("assign_og_vip_id", { p_user: userId });
  if (error) log("error", "OG VIP ID assign failed", { userId, err: error.message, ...ctx });
  else log("info", "OG VIP ID ready", { userId, ogVipId: data, ...ctx });
  try {
    const { queueYearlyVipAck } = await import("@/lib/vip-ack.server");
    await queueYearlyVipAck(supabase, userId, (data as string | null) ?? null);
  } catch (e) {
    log("error", "VIP ack notify failed", { userId, err: String(e) });
  }
}

function isYearlyPrice(priceId: unknown) {
  return /year/i.test(String(priceId ?? ""));
}

async function syncVipFromSubscription(subscription: any, env: StripeEnv) {
  const userId = await upsertSubscriptionRow(subscription, env);
  if (!userId) return;
  const status = subscription?.status as string | undefined;
  const cancelAtPeriodEnd = !!subscription?.cancel_at_period_end;
  // Cancelling only turns off auto-renew: members keep VIP until the paid
  // period ends. Stripe sends status "canceled" / subscription.deleted then.
  const keep = status === "active" || status === "trialing" || status === "past_due";
  const ctx = { subId: subscription.id, status, cancelAtPeriodEnd, env };
  if (keep) {
    await grantVipRole(userId, ctx);
    const item = subscription.items?.data?.[0];
    const priceId =
      item?.price?.lookup_key || item?.price?.metadata?.lovable_external_id || item?.price?.id;
    if (isYearlyPrice(priceId) || isYearlyPrice(subscription?.metadata?.bundleId)) {
      await assignOgVipId(userId, ctx);
    }
  } else await revokeVipRole(userId, ctx, planRanOut(subscription));
}

async function handleSubscriptionDeleted(subscription: any, env: StripeEnv) {
  const userId = await upsertSubscriptionRow({ ...subscription, status: "canceled" }, env);
  if (userId)
    await revokeVipRole(
      userId,
      { subId: subscription.id, env, reason: "deleted" },
      planRanOut(subscription),
    );
}

// One-off VIP grant from checkout completion (bundleId === vip_monthly).
// Subscription webhooks will then keep the row in sync.
async function grantVipFromCheckout(session: any, env: StripeEnv) {
  const userId = session?.metadata?.userId as string | undefined;
  if (!userId) {
    log("warn", "vip checkout missing userId", { sessionId: session?.id });
    return;
  }
  if (
    session?.payment_status &&
    session.payment_status !== "paid" &&
    session?.status !== "complete"
  ) {
    log("info", "ignoring unpaid vip checkout", { sessionId: session.id });
    return;
  }
  await grantVipRole(userId, { sessionId: session.id, env, source: "checkout" });
  // Member chose "don't auto-renew" before checkout: switch renewal off now.
  // They keep VIP for the full paid year; Stripe ends the plan after that.
  if (session?.metadata?.noAutoRenew === "1" && session?.subscription) {
    try {
      const { createStripeClient } = await import("@/lib/stripe.server");
      const subId =
        typeof session.subscription === "string" ? session.subscription : session.subscription.id;
      await createStripeClient(env).subscriptions.update(subId, { cancel_at_period_end: true });
      log("info", "auto-renew disabled at checkout", { subId, userId });
    } catch (e) {
      log("error", "disable auto-renew failed", { sessionId: session.id, err: String(e) });
    }
  }
  if (isYearlyPrice(session?.metadata?.bundleId)) {
    await assignOgVipId(userId, { sessionId: session.id, env });
  }
}

// ─── one-off card unlock of a single track (99p) ───────────────────────────
async function fulfilTrackUnlock(session: any, env: StripeEnv) {
  const meta = (session?.metadata ?? {}) as Record<string, string | undefined>;
  const userId = meta.userId;
  const songId = meta.songId;
  if (!userId || !songId) {
    log("warn", "track unlock missing metadata", { sessionId: session?.id });
    return;
  }
  if (
    session?.payment_status &&
    session.payment_status !== "paid" &&
    session.payment_status !== "no_payment_required"
  ) {
    log("info", "ignoring unpaid track unlock", { sessionId: session.id });
    return;
  }
  const { grantTrackUnlock } = await import("@/lib/track-unlock.server");
  const result = await grantTrackUnlock(
    userId,
    songId,
    `stripe:${env}:${session.id}`,
    session?.amount_total ?? null,
  );
  if (!result.ok) log("error", "track unlock failed", { userId, songId, err: result.error });
  else log("info", "track unlocked via card", { userId, songId, already: result.already });
}

// ─── refunds ───────────────────────────────────────────────────────────────
// Given a Stripe refund (or charge.refunded charge), resolve the user_id and
// upsert a row in payment_refunds keyed by refund id (idempotent).
async function upsertRefundRow(opts: {
  refundId: string;
  chargeId: string | null;
  paymentIntentId: string | null;
  amount: number;
  currency: string;
  status: string;
  reason: string | null;
  failureReason: string | null;
  env: StripeEnv;
}) {
  const supabase = await getAdminClient();
  // Resolve session + user via PI (most reliable — checkout session metadata
  // carries our userId, and we filter by payment_intent on the session list).
  let userId: string | null = null;
  let sessionId: string | null = null;
  if (opts.paymentIntentId) {
    try {
      const { createStripeClient } = await import("@/lib/stripe.server");
      const stripe = createStripeClient(opts.env);
      const sessions = await stripe.checkout.sessions.list({
        payment_intent: opts.paymentIntentId,
        limit: 1,
      });
      const s = sessions.data[0];
      // A refund doesn't carry the app label, but its checkout does.
      const app = otherAppOf(s);
      if (app) {
        log("info", "another app's refund ignored", { refundId: opts.refundId, app });
        return;
      }
      if (s) {
        sessionId = s.id;
        userId = (s.metadata?.userId as string | undefined) ?? null;
      }
    } catch (e) {
      log("warn", "refund session lookup failed", {
        refundId: opts.refundId,
        err: String((e as Error)?.message ?? e),
      });
    }
  }
  // Fallback: previous webhook row keyed by session in coin_transactions.
  if (!userId && sessionId) {
    const { data: tx } = await supabase
      .from("coin_transactions")
      .select("user_id")
      .eq("reference", `stripe:${opts.env}:${sessionId}`)
      .maybeSingle();
    userId = (tx?.user_id as string | undefined) ?? null;
  }
  if (!userId) {
    log("warn", "refund missing user_id; skipping upsert", { refundId: opts.refundId });
    return;
  }
  const { error } = await supabase.from("payment_refunds").upsert(
    {
      user_id: userId,
      stripe_refund_id: opts.refundId,
      stripe_charge_id: opts.chargeId,
      stripe_payment_intent_id: opts.paymentIntentId,
      stripe_session_id: sessionId,
      amount: opts.amount,
      currency: opts.currency,
      status: opts.status,
      reason: opts.reason,
      failure_reason: opts.failureReason,
      environment: opts.env,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_refund_id" },
  );
  if (error) log("error", "refund upsert failed", { refundId: opts.refundId, err: error.message });
  else log("info", "refund upserted", { refundId: opts.refundId, status: opts.status, userId });

  // Clawback coins for successful refunds of coin-pack purchases. VIP
  // subscription refunds are handled by subscription.deleted (role revoke).
  if (opts.status === "succeeded" && sessionId) {
    await clawbackCoinsForRefund({
      userId,
      sessionId,
      refundId: opts.refundId,
      env: opts.env,
    });
    await reverseReferralRewardsForRefund(userId, sessionId, opts.env);
  }

  if (opts.env === "live" && opts.status === "succeeded" && opts.amount > 0) {
    const { sendSaleToLedgerly } = await import("@/lib/ledgerly.server");
    await sendSaleToLedgerly({
      amount: -(opts.amount / 100),
      description: "Refund",
      reference: String(opts.paymentIntentId ?? opts.chargeId ?? opts.refundId),
      externalId: `refund_${opts.refundId}`,
    });
  }
}

// Deduct coins originally credited for a coin-pack purchase when that
// purchase is refunded. Allowed to push the balance negative per product
// decision. Idempotent per purchase (see clawback_stripe_purchase).
async function clawbackCoinsForRefund(opts: {
  userId: string;
  sessionId: string;
  refundId: string;
  env: StripeEnv;
}) {
  const supabase = await getAdminClient();
  const purchaseRef = await purchaseReference(supabase, opts.sessionId, opts.env);
  // Atomic and idempotent per purchase: refund.created, refund.updated and
  // charge.refunded all arrive for one refund, and a VIP instant refund has
  // already reversed the coins itself.
  const { data, error } = await (supabase as any).rpc("clawback_stripe_purchase", {
    _user_id: opts.userId,
    _purchase_reference: purchaseRef,
    _refund_id: opts.refundId,
    _mode: "webhook",
  });
  if (error) {
    log("error", "clawback failed", { userId: opts.userId, purchaseRef, err: error.message });
    throw new Error(`clawback failed: ${error.message}`);
  }
  const result = data as { clawed_back?: boolean; reason?: string; coins?: number } | null;
  log("info", result?.clawed_back ? "O.G CA$H clawed back" : "clawback skipped", {
    userId: opts.userId,
    purchaseRef,
    refundId: opts.refundId,
    coins: result?.coins,
    reason: result?.reason,
  });
}

// Take back the referral reward a refunded payment earned (coin pack, VIP,
// track or store). Idempotent per reward; never pushes the referrer below 0.
async function reverseReferralRewardsForRefund(userId: string, sessionId: string, env: StripeEnv) {
  const supabase = await getAdminClient();
  const { data, error } = await (supabase as any).rpc("reverse_referral_rewards_for_refund", {
    _referee_id: userId,
    _env: env,
    _session_id: sessionId,
  });
  if (error) {
    log("error", "referral reversal failed", { userId, sessionId, err: error.message });
    throw new Error(`referral reversal failed: ${error.message}`);
  }
  const result = data as { reversed?: number; coins?: number } | null;
  if (result?.reversed) {
    log("info", "referral reward reversed", { userId, sessionId, ...result });
  }
}

async function handleRefundEvent(refund: any, env: StripeEnv) {
  await upsertRefundRow({
    refundId: refund.id,
    chargeId: (typeof refund.charge === "string" ? refund.charge : refund.charge?.id) ?? null,
    paymentIntentId:
      (typeof refund.payment_intent === "string"
        ? refund.payment_intent
        : refund.payment_intent?.id) ?? null,
    amount: refund.amount ?? 0,
    currency: refund.currency ?? "gbp",
    status: refund.status ?? "pending",
    reason: refund.reason ?? null,
    failureReason: refund.failure_reason ?? null,
    env,
  });
}

async function handleChargeRefunded(charge: any, env: StripeEnv) {
  const refunds: any[] = charge?.refunds?.data ?? [];
  if (!refunds.length) {
    log("info", "charge.refunded with no refund objects", { chargeId: charge?.id });
    return;
  }
  for (const r of refunds) {
    await upsertRefundRow({
      refundId: r.id,
      chargeId: charge.id ?? null,
      paymentIntentId:
        (typeof charge.payment_intent === "string"
          ? charge.payment_intent
          : charge.payment_intent?.id) ?? null,
      amount: r.amount ?? 0,
      currency: r.currency ?? charge.currency ?? "gbp",
      status: r.status ?? "succeeded",
      reason: r.reason ?? null,
      failureReason: r.failure_reason ?? null,
      env,
    });
  }
  // A fully refunded OG SIGNAL BOT TOKEN switches the buyer's token off.
  if (charge?.refunded === true) await switchOffRefundedToken(charge, env);
}

/** A full refund of an OG SIGNAL BOT TOKEN purchase: the buyer's key goes off. Never throws. */
async function switchOffRefundedToken(charge: any, env: StripeEnv) {
  try {
    const piId =
      typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
    let meta = (charge.metadata ?? {}) as Record<string, string | undefined>;
    if (!meta.perkSlug && piId) {
      const { createStripeClient } = await import("@/lib/stripe.server");
      const pi = await createStripeClient(env).paymentIntents.retrieve(piId);
      meta = (pi?.metadata ?? {}) as Record<string, string | undefined>;
    }
    if (otherAppOf({ metadata: meta })) return;
    const { tokenPerkDays } = await import("@/lib/copier-keys");
    if (!meta.userId || !tokenPerkDays(meta.perkSlug)) return;
    const supabase = await getAdminClient();
    const { refundSignalToken } = await import("@/lib/copier-keys.server");
    const off = await refundSignalToken(supabase, meta.userId, `stripe:${env}:${charge.id}`);
    log("info", "refunded signal bot token", { userId: meta.userId, switchedOff: off });
  } catch (e) {
    log("warn", "refunded token check failed", { chargeId: charge?.id, err: String(e) });
  }
}

// ─── store items (CMS-created products) ────────────────────────────────────
async function fulfilStoreItemCheckout(session: any, env: StripeEnv) {
  const meta = (session?.metadata ?? {}) as Record<string, string | undefined>;
  const userId = meta.userId;
  const itemId = meta.storeItemId;
  if (!userId || !itemId) {
    log("warn", "store checkout missing userId/itemId", { sessionId: session?.id });
    return;
  }
  if (
    session?.payment_status &&
    session.payment_status !== "paid" &&
    session.mode !== "subscription"
  ) {
    log("info", "ignoring unpaid store session", { sessionId: session.id });
    return;
  }
  if (!session.id) throw new Error("Missing store checkout reference");
  const supabase = await getAdminClient();
  const { data: item, error } = await supabase
    .from("store_items")
    .select("perk_slug")
    .eq("id", itemId)
    .maybeSingle();
  if (error || !item) throw new Error("Could not load store item");
  const reference = `stripe:${env}:store:${session.id}`;
  const perk = item.perk_slug;

  // Only the RPC may write grants, stock and the final marker. Until the
  // pending SQL is installed its absence must release the event for retry.
  async function fulfil(key?: { key: string; value: string }, previous?: string) {
    const { data, error } = await (supabase as any).rpc("fulfil_store_checkout", {
      p_user: userId,
      p_item: itemId,
      p_reference: reference,
      p_perk: perk,
      p_key: key?.key ?? null,
      p_value: key?.value ?? null,
      p_previous: previous ?? null,
    });
    if (error || typeof data !== "boolean") throw new Error("Store checkout grant failed");
    return data; // false means a competing delivery already committed.
  }

  const { tokenPerkDays } = await import("@/lib/copier-keys");
  const passes = Math.min(12, Math.max(1, Math.floor(Number(meta.quantity) || 1)));
  const tokenDays = (tokenPerkDays(perk) ?? 0) * passes;
  if (!tokenDays) {
    await fulfil();
    return;
  }

  // Keep the existing token calculation and post-save notifications. Route
  // its key save through the checkout transaction, never a standalone upsert.
  const { grantSignalToken } = await import("@/lib/copier-keys.server");
  const previous = new Map<string, string>();
  let duplicate = false;
  let saved = false;
  const checkout = Object.create(supabase);
  checkout.from = (table: string) => {
    if (table !== "site_content") return (supabase as any).from(table);
    const content = supabase.from("site_content");
    return {
      select: () => ({
        like: (column: "key", pattern: string) => ({
          async limit(count: number) {
            const result = await content
              .select("key, value")
              .like(column, pattern)
              .limit(count)
              .throwOnError();
            for (const row of result.data) {
              previous.set(row.key, row.value);
            }
            return result;
          },
        }),
      }),
      async upsert(row: { key: string; value: string }) {
        saved = await fulfil(row, previous.get(row.key));
        duplicate = !saved;
        // The losing handler must also skip the audit and Telegram message.
        return { error: duplicate ? "already fulfilled" : null };
      },
    };
  };
  const result = await grantSignalToken(checkout, userId, tokenDays, reference);
  if (!duplicate && (!result.ok || !saved)) throw new Error("Store token grant failed");
}

// ─── dispatch ──────────────────────────────────────────────────────────────
export async function handleEvent(
  event: { id: string; type: string; data: { object: any } },
  env: StripeEnv,
) {
  const app = otherAppOf(event.data?.object);
  if (app) {
    log("info", "another app's event ignored", { eventId: event.id, type: event.type, env, app });
    return;
  }
  log("info", "handling event", { eventId: event.id, type: event.type, env });
  switch (event.type) {
    case "checkout.session.completed":
    case "transaction.completed": {
      const session = event.data.object;
      const bundleId = session?.metadata?.bundleId as string | undefined;
      const kind = session?.metadata?.kind as string | undefined;
      if (kind === "track_unlock") await fulfilTrackUnlock(session, env);
      else if (bundleId?.startsWith("store:")) await fulfilStoreItemCheckout(session, env);
      else if (isVipBundle(bundleId)) await grantVipFromCheckout(session, env);
      else await creditCoinsForSession(session, env);
      if (env === "live" && (session?.payment_status ?? "paid") === "paid") {
        const amount = Number(session?.amount_total ?? 0) / 100;
        if (amount > 0) {
          const item =
            kind === "track_unlock"
              ? "Track unlock"
              : bundleId?.startsWith("store:")
                ? `Store item ${bundleId.slice(6)}`
                : isVipBundle(bundleId)
                  ? "PRO subscription"
                  : ((findCoinPackByBundleId(bundleId ?? "") as { label?: string } | undefined)
                      ?.label ??
                    bundleId ??
                    "Digital Purchase");
          const { syncSaleToLedgerly } = await import("@/lib/ledgerly.server");
          await syncSaleToLedgerly({
            amount,
            description: `Sale: ${item || "Digital Purchase"}`,
            reference: String(session?.payment_intent ?? session?.id),
            externalId: String(session?.id ?? event.id),
          });
        }
      }
      break;
    }
    case "invoice.paid": {
      // VIP renewals (first invoice is already covered by checkout.session.completed)
      const inv = event.data.object;
      if (
        env === "live" &&
        inv?.billing_reason === "subscription_cycle" &&
        Number(inv?.amount_paid) > 0
      ) {
        const { syncSaleToLedgerly } = await import("@/lib/ledgerly.server");
        await syncSaleToLedgerly({
          amount: Number(inv.amount_paid) / 100,
          description: "Sale: PRO subscription renewal",
          reference: String(inv.number ?? inv.id),
          externalId: String(inv.id),
        });
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
      await syncVipFromSubscription(event.data.object, env);
      break;
    case "customer.subscription.deleted":
      await handleSubscriptionDeleted(event.data.object, env);
      break;
    case "charge.refunded":
      await handleChargeRefunded(event.data.object, env);
      break;
    case "refund.created":
    case "refund.updated":
    case "refund.failed":
    case "charge.refund.updated":
      await handleRefundEvent(event.data.object, env);
      break;
    default:
      log("info", "unhandled event", { type: event.type });
  }
}

export type StripeEventLike = { id: string; type: string; data: { object: any } };

/**
 * Handle one verified Stripe event once: "duplicate" when it was already
 * handled (by either path), "done" when it ran now. On a handler error the
 * idempotency marker is released and the error rethrown, so the next delivery
 * (a Stripe retry or the hub collector's next pass) tries again.
 */
export async function processStripeEvent(
  event: StripeEventLike,
  env: StripeEnv,
): Promise<"done" | "duplicate"> {
  const summary = {
    objectId: event.data?.object?.id,
    customer: event.data?.object?.customer,
    status: event.data?.object?.status,
    bundleId: event.data?.object?.metadata?.bundleId,
  };
  if (await alreadyProcessed(event.id, event.type, env, summary)) return "duplicate";
  try {
    await handleEvent(event, env);
  } catch (handlerErr) {
    // Release the marker so the next delivery is processed instead of being
    // dropped as a duplicate. Every handler is idempotent.
    const supabase = await getAdminClient();
    await supabase.from("stripe_webhook_events").delete().eq("event_id", event.id);
    throw handlerErr;
  }
  return "done";
}
