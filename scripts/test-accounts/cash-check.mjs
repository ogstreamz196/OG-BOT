// O.G CA$H end to end with the test member, against this PC's own private database only (see README.md).
// It uses the site's real code and the database's real rules, mints what it needs and takes it all back.
import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { ACCOUNTS, DB_URL, SCHEMA, assertLocal, localKeys } from "./accounts.mjs";

assertLocal(DB_URL);
const keys = localKeys();
Object.assign(process.env, {
  SUPABASE_URL: DB_URL,
  SUPABASE_SERVICE_ROLE_KEY: keys.service,
  SUPABASE_PUBLISHABLE_KEY: keys.anon,
  DB_SCHEMA: SCHEMA,
});
const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
const cash = await import("@/lib/og-cash.server");
const { Route } = await import("@/routes/api/public/ogcash");

const APP = "og-cash-check";
const RUN = `${Date.now()}`;
const CAP = 40;
const MINT = 100;
let key, user, start, ledgerStart;

const api = async (body, k = key) => {
  const res = await Route.options.server.handlers.POST({
    request: new Request("http://localhost/api/public/ogcash", {
      method: "POST",
      headers: { "content-type": "application/json", ...(k ? { "x-ogcash-key": k } : {}) },
      body: JSON.stringify(body),
    }),
  });
  return { status: res.status, ...(await res.json()) };
};
const balance = async () => (await api({ action: "balance", user })).balance;
const ledger = async () => {
  const { data, error } = await db.from("coin_transactions").select("amount").eq("user_id", user);
  if (error) throw error;
  return data.reduce((sum, r) => sum + r.amount, 0);
};
const spend = (order_id, amount) => api({ action: "spend", user, amount, order_id });
const clearDay = () => db.from("site_content").delete().eq("key", `cash.day.${APP}`);

beforeAll(async () => {
  const { data, error } = await db
    .from("profiles")
    .select("id")
    .eq("email", ACCOUNTS.member.email)
    .maybeSingle();
  if (error || !data) throw new Error("The test member isn't in the private database.");
  user = data.id;
  const made = await cash.makeAppKey(db, APP, "O.G CA$H check", CAP, "https://example.com/back");
  key = made.key;
  await clearDay();
  start = await balance();
  ledgerStart = await ledger();
}, 60_000);

afterAll(async () => {
  if (!user) return;
  // Take back whatever is above where the member started, then remove only this check's own rows.
  const extra = (await balance()) - start;
  if (extra > 0) {
    const { error } = await db.rpc("deduct_coins", {
      p_user: user,
      p_amount: extra,
      p_reference: `cash-check-take-back:${RUN}`,
    });
    if (error) throw error;
  }
  const end = await balance();
  const moved = (await ledger()) - ledgerStart;
  await cash.removeApp(db, APP);
  await clearDay();
  await db.from("site_content").delete().like("key", `cash.claimed.${APP}.%`);
  console.log(
    `Minted ${MINT}, took back ${extra}. Balance ${start} before, ${end} after. Ledger moved ${moved}.`,
  );
  expect(end).toBe(start);
  expect(moved).toBe(0);
}, 60_000);

it("mints for the test member, once", async () => {
  const mint = () =>
    db.rpc("credit_coin_transaction", {
      _user_id: user,
      _amount: MINT,
      _type: "stripe_purchase",
      _reference: `cash-check-mint:${RUN}`,
    });
  expect((await mint()).data).toMatchObject({ credited: true, balance: start + MINT });
  expect((await mint()).data).toMatchObject({ credited: false, balance: start + MINT });
});

it("refuses no key and a wrong key", async () => {
  expect(await api({ action: "balance", user }, null)).toMatchObject({ status: 401 });
  expect(await api({ action: "balance", user }, `ogc_${APP}_wrong`)).toMatchObject({
    status: 401,
    reason: "bad_key",
  });
});

it("spends 1, and the same order only once", async () => {
  const before = await balance();
  expect(await spend(`one-${RUN}`, 1)).toMatchObject({
    ok: true,
    charged: true,
    balance: before - 1,
  });
  expect(await spend(`one-${RUN}`, 1)).toMatchObject({ ok: true, charged: false });
  await Promise.all([1, 2, 3].map(() => spend(`same-${RUN}`, 1)));
  expect(await balance()).toBe(before - 2);
});

it("refuses when there's too little O.G CA$H, taking nothing", async () => {
  const app = { ...(await cash.appOfKey(db, key)), dailyCap: 1_000_000 };
  const before = await balance();
  expect(
    await cash.cashSpend(db, app, { user, amount: before + 1, order_id: `big-${RUN}` }),
  ).toEqual({ ok: false, reason: "not_enough" });
  expect(await balance()).toBe(before);
});

it("refunds once, one after another or together", async () => {
  const before = await balance();
  const refund = (order_id) => api({ action: "refund", order_id });
  expect(await refund(`one-${RUN}`)).toMatchObject({
    ok: true,
    refunded: true,
    balance: before + 1,
  });
  expect(await refund(`one-${RUN}`)).toMatchObject({ ok: true, refunded: false });
  await Promise.all([1, 2, 3].map(() => refund(`same-${RUN}`)));
  expect(await balance()).toBe(before + 2);
  expect(await refund(`never-${RUN}`)).toMatchObject({ ok: false, reason: "no_such_order" });
});

it("pays on the pay page, and the receipt is claimed once", async () => {
  const secret = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(secret).digest("base64url");
  const before = await balance();
  const paid = await cash.payApp(db, user, { app: APP, amount: 5, item: "small", challenge });
  expect(paid).toMatchObject({ ok: true, balance: before - 5 });
  const receipt = paid.url.split("#og-cash=")[1];
  const claim = (s = secret, r = receipt) => api({ action: "claim", receipt: r, secret: s });
  expect(await claim("someone-else")).toMatchObject({ ok: false, reason: "bad_receipt" });
  expect(await claim(secret, `${receipt}x`)).toMatchObject({ ok: false, reason: "bad_receipt" });
  const tries = await Promise.all([claim(), claim(), claim()]);
  expect(tries.filter((r) => r.ok)).toHaveLength(1);
  expect(tries.find((r) => r.ok)).toMatchObject({ item: "small", amount: 5 });
  expect(await claim()).toMatchObject({ ok: false, reason: "already_claimed" });
});

it("won't hand over an item for a refunded payment", async () => {
  const secret = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(secret).digest("base64url");
  const paid = await cash.payApp(db, user, { app: APP, amount: 2, item: "small", challenge });
  await api({ action: "refund", order_id: `pay:${challenge}` });
  const receipt = paid.url.split("#og-cash=")[1];
  expect(await api({ action: "claim", receipt, secret })).toMatchObject({
    ok: false,
    reason: "not_paid",
  });
});

it("holds the daily limit when requests arrive together", async () => {
  await clearDay();
  const before = await balance();
  const all = await Promise.all(Array.from({ length: 8 }, (_, i) => spend(`cap-${RUN}-${i}`, 15)));
  expect(all.filter((r) => r.ok)).toHaveLength(2);
  expect(await balance()).toBe(before - 30);
}, 30_000);

it("counts the same order once against the limit when it arrives twice at once", async () => {
  await clearDay();
  const before = await balance();
  const all = await Promise.all([1, 2, 3].map(() => spend(`twin-${RUN}`, 20)));
  expect(all.every((r) => r.ok)).toBe(true);
  expect(await balance()).toBe(before - 20);
  const { data } = await db
    .from("site_content")
    .select("value")
    .eq("key", `cash.day.${APP}`)
    .single();
  expect(JSON.parse(data.value).spent).toBe(20);
}, 30_000);
