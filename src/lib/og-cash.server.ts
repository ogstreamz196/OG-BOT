// O.G CA$H for other OGSTREAMZ apps, through OG B0T's own ledger (coin_transactions with deduct_coins /
// credit_coin_transaction), so a balance always equals its ledger. Each app calls from its own server with its
// own app key (made by the Boss in Pricing controls, stored only as a hash). Spends are idempotent on app +
// order id; each app has a daily cap and the Boss has no limit. No cash-out, ever.
import { createHash, randomBytes } from "crypto";
import {
  CASH_APPS_KEY,
  CASH_DAY_PREFIX,
  DEFAULT_DAILY_CAP,
  capRoom,
  cleanAppId,
  cleanOrderId,
  parseApps,
  uuidFromHex,
  type AppEntry,
} from "./og-cash";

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
  const { data: done } = await admin
    .from("coin_transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("reference", reference)
    .eq("type", "generation")
    .limit(1);
  if (Array.isArray(done) && done.length)
    return { ok: true as const, charged: false, balance: (await balanceOf(admin, userId)) ?? 0 };
  // The app's daily cap (the Boss has no limit).
  const { data: boss } = await admin.rpc("has_role", { _user_id: userId, _role: "boss" });
  const today = new Date().toISOString().slice(0, 10);
  const dayKey = `${CASH_DAY_PREFIX}${app.id}`;
  let day: { day?: string; spent?: number } | null = null;
  try {
    day = JSON.parse((await readValue(admin, dayKey)) ?? "null");
  } catch {
    day = null;
  }
  const room = capRoom(day, today, amount, app.dailyCap);
  if (boss !== true && !room.ok) return { ok: false as const, reason: "app_daily_cap" };
  const { data: balance, error } = await admin.rpc("deduct_coins", {
    p_user: userId,
    p_amount: amount,
    p_reference: reference,
  });
  if (error)
    return {
      ok: false as const,
      reason: /insufficient/i.test(error.message ?? "") ? "not_enough" : "failed",
    };
  if (boss !== true) await writeValue(admin, dayKey, { day: today, spent: room.spent + amount });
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
  const { data: spent } = await admin
    .from("coin_transactions")
    .select("user_id, amount")
    .eq("reference", reference)
    .eq("type", "generation")
    .limit(1);
  const row = (spent as { user_id: string; amount: number }[] | null)?.[0];
  if (!row) return { ok: false as const, reason: "no_such_order" };
  const refundRef = `ogcash-refund:${reference}`;
  const { data: back } = await admin
    .from("coin_transactions")
    .select("id")
    .eq("reference", refundRef)
    .limit(1);
  if (Array.isArray(back) && back.length)
    return {
      ok: true as const,
      refunded: false,
      balance: (await balanceOf(admin, row.user_id)) ?? 0,
    };
  const { data, error } = await admin.rpc("credit_coin_transaction", {
    _user_id: row.user_id,
    _amount: Math.abs(Number(row.amount)),
    _type: "refund",
    _reference: refundRef,
  });
  if (error) return { ok: false as const, reason: "failed" };
  return {
    ok: true as const,
    refunded: true,
    balance: Number((data as { balance?: number } | null)?.balance ?? 0),
  };
}
