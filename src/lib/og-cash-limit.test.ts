import { expect, it, vi } from "vitest";
import { cashSpend, moveDaySpend } from "./og-cash.server";

vi.mock("./boss-role", () => ({ isBossUser: async () => false }));

const USER = "11111111-1111-4111-8111-111111111111";
const app = { id: "shop", name: "Shop", hash: "h", dailyCap: 10, createdAt: "" };

/** A pretend database: every call waits a moment, so requests really overlap. */
function database(coins: number) {
  const content = new Map<string, string>();
  const orders = new Set<string>();
  const state = { coins };
  const later = async <T>(run: () => T) => {
    await new Promise((r) => setTimeout(r, Math.random() * 4));
    return run();
  };
  const table = (name: string) => {
    const where: Record<string, string> = {};
    let change: { value: string } | null = null;
    const q = {
      select: () =>
        change
          ? later(() => {
              if (content.get(where.key) !== where.value) return { data: [] };
              content.set(where.key, change!.value);
              return { data: [{ key: where.key }] };
            })
          : q,
      eq: (c: string, v: string) => {
        where[c] = v;
        return q;
      },
      update: (row: { value: string }) => {
        change = row;
        return q;
      },
      insert: (row: { key: string; value: string }) =>
        later(() => {
          if (content.has(row.key)) return { error: { code: "23505" } };
          content.set(row.key, row.value);
          return { error: null };
        }),
      limit: () =>
        later(() => ({ data: orders.has(where.reference) ? [{ id: "1" }] : [], error: null })),
      maybeSingle: () =>
        later(() => ({
          data:
            name === "profiles"
              ? { coin_balance: state.coins }
              : content.has(where.key)
                ? { value: content.get(where.key)! }
                : null,
          error: null,
        })),
    };
    return q;
  };
  const rpc = (_: string, a: { p_amount: number; p_reference: string }) =>
    later(() => {
      if (orders.has(a.p_reference)) return { data: state.coins, error: null };
      if (state.coins < a.p_amount) return { data: null, error: { message: "insufficient_coins" } };
      state.coins -= a.p_amount;
      orders.add(a.p_reference);
      return { data: state.coins, error: null };
    });
  const spentToday = () => JSON.parse(content.get("cash.day.shop") ?? "{}").spent;
  return { admin: { from: table, rpc }, state, content, spentToday };
}
const buy = (db: ReturnType<typeof database>, order: string, amount: number) =>
  cashSpend(db.admin, app, { user: USER, amount, order_id: order });

it("holds the daily limit when requests arrive together", async () => {
  const db = database(1000);
  const all = await Promise.all(Array.from({ length: 8 }, (_, i) => buy(db, `o${i}`, 4)));
  expect(all.filter((r) => r.ok)).toHaveLength(2);
  expect(db.state.coins).toBe(992);
  expect(db.spentToday()).toBe(8);
});

it("gives the room back when the member can't pay", async () => {
  const db = database(3);
  expect(await buy(db, "a", 5)).toEqual({ ok: false, reason: "not_enough" });
  expect(db.spentToday()).toBe(0);
  expect((await buy(db, "b", 3)).ok).toBe(true);
  expect(db.spentToday()).toBe(3);
});

it("charges the same order once, one after another or together", async () => {
  const db = database(100);
  expect(await buy(db, "a", 2)).toMatchObject({ ok: true, charged: true, balance: 98 });
  expect(await buy(db, "a", 2)).toMatchObject({ ok: true, charged: false, balance: 98 });
  await Promise.all([buy(db, "b", 2), buy(db, "b", 2)]);
  expect(db.state.coins).toBe(96);
});

it("starts again on a new day and never gives back into it", async () => {
  const db = database(100);
  db.content.set("cash.day.shop", JSON.stringify({ day: "2000-01-01", spent: 10 }));
  expect(await moveDaySpend(db.admin, app, "2000-01-02", 4)).toBe("ok");
  expect(await moveDaySpend(db.admin, app, "2000-01-01", -4)).toBe("ok");
  expect(db.spentToday()).toBe(4);
});
