import { expect, it, vi } from "vitest";
import { cashRefund } from "./og-cash.server";
import { creditRefund, refundDissCharge } from "./cash-refund.server";

// Model the existing partial unique index, including the absence of one for 'refund'.
// All readers see the same pre-credit snapshot, even on a single JS event loop.
it.each(["diss", "app"])("pays one of twelve concurrent %s refunds", async (path) => {
  const admin = { from: vi.fn(), rpc: vi.fn() };
  const attemptId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const amount = path === "app" ? 17 : 5;
  const charge = { user_id: userId, amount: -amount, reference: attemptId, type: "generation" };
  const keys = new Set<string>();
  let balance = 0;
  admin.from.mockImplementation(() => {
    let generation = false;
    return {
      select() {
        return this;
      },
      eq(key: string, value: string) {
        if (key === "type") generation = value === "generation";
        return this;
      },
      limit: async () => ({ data: generation ? [charge] : [] }),
      in: async () => ({ data: path === "diss" ? [charge] : [] }),
      maybeSingle: async () => ({ data: { coin_balance: balance } }),
    };
  });
  admin.rpc.mockImplementation(async (name, args) => {
    expect(name).toBe("credit_coin_transaction");
    expect(args._user_id).toBe(userId);
    if (args._type === "lyric_video_unlock" && keys.has(args._reference))
      return {
        error: { code: "23505", message: 'duplicate key violates "coin_tx_lyric_video_unique"' },
      };
    keys.add(args._reference);
    balance += args._amount;
    return { data: { credited: true, balance } };
  });
  const app = { id: "test" } as Parameters<typeof cashRefund>[1];
  const results = await Promise.all(
    Array.from({ length: 12 }, () =>
      path === "diss"
        ? refundDissCharge(
            admin as unknown as Parameters<typeof refundDissCharge>[0],
            userId,
            attemptId,
          )
        : cashRefund(admin, app, { order_id: "fixture" }),
    ),
  );
  expect(balance).toBe(amount);
  expect(results.filter((r) => "refunded" in r && r.refunded)).toHaveLength(1);
  expect(results.filter((r) => "refunded" in r && !r.refunded)).toHaveLength(11);
});

it.each(["diss_refund", "ogcash-refund", "cash_refund"])(
  "honours earlier %s credits",
  async (prefix) => {
    const user = crypto.randomUUID();
    const ref = crypto.randomUUID();
    const prior = prefix === "cash_refund" ? `${prefix}:${user}:${ref}` : `${prefix}:${ref}`;
    const admin = {
      rpc: vi.fn(),
      from() {
        return this;
      },
      select() {
        return this;
      },
      eq() {
        return this;
      },
      async in(_field: string, values: string[]) {
        return {
          data: [
            { reference: ref, amount: -5, type: "generation" },
            { reference: prior, amount: 5 },
          ].filter((row) => values.includes(row.reference)),
        };
      },
    };
    expect(
      await refundDissCharge(admin as unknown as Parameters<typeof refundDissCharge>[0], user, ref),
    ).toEqual({ refunded: false });
    expect(admin.rpc).not.toHaveBeenCalled();
  },
);

it("does not swallow unrelated unique violations", async () => {
  const rpc = async () => ({ data: null, error: { code: "23505", message: "other index" } });
  await expect(creditRefund(rpc, "member", 5, "charge")).rejects.toThrow("Refund failed");
});
