// O.G CA$H for other OGSTREAMZ apps, through OG B0T's own ledger (coin_transactions with deduct_coins /
// credit_coin_transaction), so a balance always equals its ledger. Each app calls from its own server with its
// own app key (made by the Boss in Pricing controls, stored only as a hash). Spends are idempotent on app +
// order id; each app has a daily cap and the Boss has no limit. No cash-out, ever.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import {
  CASH_APPS_KEY,
  CASH_DAY_PREFIX,
  DEFAULT_DAILY_CAP,
  capRoom,
  cleanReturnUrl,
  isChallenge,
  returnUrlOf,
  cleanAppId,
  cleanOrderId,
  parseApps,
  uuidFromHex,
  type AppEntry,
} from "./og-cash";
import { creditRefund, refundRefs } from "./cash-refund.server";
import { isBossUser } from "./boss-role";

type Admin = any;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function readValue(admin: Admin, key: string): Promise<string | null> {
  const { data } = await admin.from("site_content").select("value").eq("key", key).maybeSingle();
  return (data as { value?: string } | null)?.value ?? null;
}
async function writeValue(admin: Admin, key: string, value: unknown) {
  await admin
    .from("site_content")
    .upsert(
      { key, value: JSON.stringify(value), updated_at: new Date().toISOString() },
      { onConflict: "key" },
    );
}

export async function listApps(admin: Admin): Promise<Record<string, AppEntry>> {
  return parseApps(await readValue(admin, CASH_APPS_KEY));
}

/** The Boss makes (or remakes) an app's key; shown once. */
export async function makeAppKey(
  admin: Admin,
  appId: string,
  name: string,
  dailyCap?: number,
  returnUrl?: string,
): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const id = cleanAppId(appId);
  if (!id)
    return { ok: false, message: "Use lower-case letters, digits and dashes for the app id." };
  const key = `ogc_${id}_${randomBytes(24).toString("base64url")}`;
  const apps = await listApps(admin);
  apps[id] = {
    name: name.trim().slice(0, 60) || id,
    hash: sha(key),
    dailyCap: dailyCap && dailyCap > 0 ? Math.floor(dailyCap) : DEFAULT_DAILY_CAP,
    createdAt: new Date().toISOString(),
    ...(cleanReturnUrl(returnUrl) || apps[id]?.returnUrl
      ? { returnUrl: cleanReturnUrl(returnUrl) ?? apps[id]?.returnUrl }
      : {}),
  };
  await writeValue(admin, CASH_APPS_KEY, apps);
  return { ok: true, key };
}

export async function removeApp(admin: Admin, appId: string): Promise<void> {
  const apps = await listApps(admin);
  delete apps[appId];
  await writeValue(admin, CASH_APPS_KEY, apps);
}

/** The app a key belongs to, or null. */
export async function appOfKey(
  admin: Admin,
  key: string,
): Promise<(AppEntry & { id: string }) | null> {
  const m = /^ogc_([a-z0-9-]+)_/.exec(key);
  if (!m) return null;
  const app = (await listApps(admin))[m[1]];
  return app && app.hash === sha(key) ? { ...app, id: m[1] } : null;
}

async function balanceOf(admin: Admin, userId: string): Promise<number | null> {
  const { data } = await admin
    .from("profiles")
    .select("coin_balance")
    .eq("id", userId)
    .maybeSingle();
  const b = (data as { coin_balance?: number } | null)?.coin_balance;
  return typeof b === "number" ? b : null;
}

const refOf = (appId: string, orderId: string) => uuidFromHex(sha(`ogcash:${appId}:${orderId}`));
const okUser = (v: unknown) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function cashBalance(admin: Admin, user: unknown) {
  if (!okUser(user)) return { ok: false as const, reason: "bad_user" };
  const balance = await balanceOf(admin, user as string);
  return balance == null
    ? { ok: false as const, reason: "no_account" }
    : { ok: true as const, balance };
}

type DaySpend = {
  v?: string;
  day?: string;
  spent?: number;
  orders?: Record<string, [requests: number, amount: number]>;
};

/**
 * Add to (or give back from) an app's spend today. The row only changes if it still holds what was read, so two
 * requests at once can't both use the same room; the loser reads again. Can't be sure = not allowed.
 * Each order counts once a day: `orders` holds how many requests share it and its amount, so the same order sent
 * twice at once joins the first one's room, and the room is only given back when the last of them has failed.
 */
export async function moveDaySpend(
  admin: Admin,
  app: Pick<AppEntry, "dailyCap"> & { id: string },
  today: string,
  amount: number,
  reference: string,
): Promise<"ok" | "full" | "busy"> {
  const order = reference.replace(/-/g, "").slice(0, 16);
  const key = `${CASH_DAY_PREFIX}${app.id}`;
  for (let attempt = 0; attempt < 12; attempt++) {
    const { data, error } = await admin
      .from("site_content")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    if (error) return "busy";
    const before = (data as { value: string } | null)?.value;
    let day: DaySpend | null = null;
    try {
      day = JSON.parse(before ?? "null");
    } catch {
      day = null;
    }
    const orders = { ...(day?.day === today ? day.orders : null) };
    const [requests, held] = orders[order] ?? [0, 0];
    let change = amount;
    if (amount > 0) {
      // The same order at another price isn't the same purchase.
      if (requests && held !== amount) return "busy";
      if (requests) change = 0;
      orders[order] = [requests + 1, amount];
    } else {
      // A new day has started since: nothing to give back.
      if (!requests) return "ok";
      if (requests > 1) {
        change = 0;
        orders[order] = [requests - 1, held];
      } else delete orders[order];
    }
    const room = capRoom(day, today, change, app.dailyCap);
    if (change > 0 && !room.ok) return "full";
    // `v` comes first and is new each time: matching on it keeps a long list of orders out of the request.
    const value = JSON.stringify({
      v: randomBytes(9).toString("hex"),
      day: today,
      spent: Math.max(0, room.spent + change),
      orders,
    });
    if (before === undefined) {
      const made = await admin
        .from("site_content")
        .insert({ key, value, updated_at: new Date().toISOString() });
      if (!made.error) return "ok";
    } else {
      const write = admin
        .from("site_content")
        .update({ value, updated_at: new Date().toISOString() })
        .eq("key", key);
      const { data: won } = await (
        day?.v ? write.like("value", `{"v":"${day.v}"%`) : write.eq("value", before)
      ).select("key");
      if (won?.length === 1) return "ok";
    }
    await new Promise((next) => setTimeout(next, 10 + Math.random() * 40 * (attempt + 1)));
  }
  return "busy";
}

export async function cashSpend(
  admin: Admin,
  app: AppEntry & { id: string },
  input: { user?: unknown; amount?: unknown; order_id?: unknown },
) {
  const user = input.user;
  const amount = Math.floor(Number(input.amount));
  const order = cleanOrderId(input.order_id);
  if (!okUser(user)) return { ok: false as const, reason: "bad_user" };
  if (!order) return { ok: false as const, reason: "bad_order_id" };
  if (!(amount > 0 && amount <= 100_000)) return { ok: false as const, reason: "bad_amount" };
  const userId = user as string;
  const reference = refOf(app.id, order);
  // Already paid: the same answer again, nothing taken twice.
  const { data: done, error: lookupError } = await admin
    .from("coin_transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("reference", reference)
    .eq("type", "generation")
    .limit(1);
  if (lookupError) return { ok: false as const, reason: "failed" };
  if (Array.isArray(done) && done.length)
    return { ok: true as const, charged: false, balance: (await balanceOf(admin, userId)) ?? 0 };
  // The app's daily cap (the Boss has no limit).
  const boss = await isBossUser(admin, userId);
  const today = new Date().toISOString().slice(0, 10);
  if (boss !== true) {
    // The day's room is taken before the O.G CA$H, so requests at the same moment can't share it.
    const held = await moveDaySpend(admin, app, today, amount, reference);
    if (held !== "ok")
      return { ok: false as const, reason: held === "full" ? "app_daily_cap" : "failed" };
  }
  const { data: balance, error } = await admin.rpc("deduct_coins", {
    p_user: userId,
    p_amount: amount,
    p_reference: reference,
  });
  if (error) {
    if (boss !== true) await moveDaySpend(admin, app, today, -amount, reference);
    return {
      ok: false as const,
      reason: /insufficient/i.test(error.message ?? "") ? "not_enough" : "failed",
    };
  }
  return { ok: true as const, charged: true, balance: Number(balance) };
}

export async function cashRefund(
  admin: Admin,
  app: AppEntry & { id: string },
  input: { order_id?: unknown },
) {
  const order = cleanOrderId(input.order_id);
  if (!order) return { ok: false as const, reason: "bad_order_id" };
  const reference = refOf(app.id, order);
  const { data: spent, error } = await admin
    .from("coin_transactions")
    .select("user_id, amount")
    .eq("reference", reference)
    .eq("type", "generation")
    .limit(2);
  if (error || spent?.length > 1) return { ok: false as const, reason: "failed" };
  const row = (spent as { user_id: string; amount: number }[] | null)?.[0];
  if (!row || !(row.amount < 0)) return { ok: false as const, reason: "no_such_order" };
  try {
    const refundedBefore = await hasRefund(admin, row.user_id, reference);
    const result = refundedBefore
      ? { refunded: false, balance: undefined }
      : await creditRefund(admin.rpc.bind(admin), row.user_id, -row.amount, reference);
    return {
      ok: true as const,
      refunded: result.refunded,
      balance: result.balance ?? (await balanceOf(admin, row.user_id)) ?? 0,
    };
  } catch {
    return { ok: false as const, reason: "failed" };
  }
}

async function hasRefund(admin: Admin, user: string, reference: string) {
  const { data, error } = await admin
    .from("coin_transactions")
    .select("id")
    .eq("user_id", user)
    .in("reference", refundRefs(user, reference));
  if (error || !data) throw new Error("Refund check failed");
  return data.length > 0;
}

/* ── Pay page receipts ─────────────────────────────────────────────────────── */
// An app sends the member to ogbot.co.uk/cash-pay with a price and a device challenge. The member pays there,
// signed in to OG B0T, and goes back with a receipt (in the #fragment). The app's server claims it once with its
// app key and the device secret, then gives the item. Nothing that can spend O.G CA$H ever sits in the app.

const RECEIPT_TTL_S = 30 * 60;
const b64url = (b: Buffer) => b.toString("base64url");
function receiptSig(payload: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Server key missing");
  return b64url(createHmac("sha256", `ogcash-receipt:${secret}`).update(payload).digest());
}

type Receipt = { a: string; o: string; u: number; i: string; c: string; e: number };

function signReceipt(r: Omit<Receipt, "e">, now = Date.now()) {
  const payload = b64url(
    Buffer.from(JSON.stringify({ ...r, e: Math.floor(now / 1000) + RECEIPT_TTL_S })),
  );
  return `${payload}.${receiptSig(payload)}`;
}

function readReceipt(token: unknown, now = Date.now()): Receipt | null {
  if (typeof token !== "string" || token.length > 1200) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const want = Buffer.from(receiptSig(payload));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const r = JSON.parse(Buffer.from(payload, "base64url").toString()) as Receipt;
    return typeof r.e === "number" && r.e * 1000 >= now ? r : null;
  } catch {
    return null;
  }
}

/** The member pays an app on the pay page; returns where to send them back with the receipt. */
export async function payApp(
  admin: Admin,
  userId: string,
  req: { app: string; amount: number; item: string; challenge: string },
): Promise<{ ok: true; url: string; balance: number } | { ok: false; reason: string }> {
  const app = (await listApps(admin))[req.app];
  const back = app ? returnUrlOf(req.app, app) : null;
  if (!app || !back) return { ok: false, reason: "unknown_app" };
  const order = `pay:${req.challenge}`;
  const spent = await cashSpend(
    admin,
    { ...app, id: req.app },
    { user: userId, amount: req.amount, order_id: order },
  );
  if (!spent.ok) return spent;
  const receipt = signReceipt({
    a: req.app,
    o: order,
    u: req.amount,
    i: req.item,
    c: req.challenge,
  });
  return { ok: true, url: `${back}#og-cash=${receipt}`, balance: spent.balance };
}

/** The app's server claims a receipt once, proving it holds the device secret. */
export async function claimReceipt(
  admin: Admin,
  app: AppEntry & { id: string },
  input: { receipt?: unknown; secret?: unknown },
) {
  const r = readReceipt(input.receipt);
  if (!r || r.a !== app.id || !isChallenge(r.c))
    return { ok: false as const, reason: "bad_receipt" };
  const secret = typeof input.secret === "string" ? input.secret : "";
  if (b64url(createHash("sha256").update(secret).digest()) !== r.c)
    return { ok: false as const, reason: "bad_receipt" };
  // Paid and not refunded?
  const reference = refOf(app.id, r.o);
  const { data: rows, error: lookupError } = await admin
    .from("coin_transactions")
    .select("user_id, amount")
    .eq("type", "generation")
    .eq("reference", reference)
    .limit(2);
  if (lookupError || rows?.length !== 1 || rows[0].amount !== -r.u)
    return { ok: false as const, reason: "not_paid" };
  try {
    if (await hasRefund(admin, rows[0].user_id, reference))
      return { ok: false as const, reason: "not_paid" };
  } catch {
    return { ok: false as const, reason: "not_paid" };
  }
  // Once only: the marker row's key is unique.
  const { error } = await admin.from("site_content").insert({
    key: `cash.claimed.${app.id}.${sha(r.o).slice(0, 32)}`,
    value: JSON.stringify({ at: new Date().toISOString(), item: r.i, amount: r.u }),
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false as const, reason: "already_claimed" };
  return { ok: true as const, item: r.i, amount: r.u, order_id: r.o };
}
