import { beforeEach, expect, it, vi } from "vitest";
import { processStripeEvent } from "./stripe-events.server";

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from, rpc } }));

let onRead: () => Promise<void>;

const events = new Set<string>();
const item = { coin_reward: 0, perk_slug: "vault_pass", stock_sold: 0 };
let coins = 0;
let passes = 0;
let done = false;
let fail = false;
let filed: string[] = [];

function deliver(id: string, bundleId = "store:item", payment_status = "paid") {
  const metadata = { bundleId, userId: "buyer", storeItemId: "item", coins: "5" };
  const object = { id: "checkout", metadata, payment_status };
  return processStripeEvent(
    { id, type: "checkout.session.completed", data: { object } },
    "sandbox",
  );
}

beforeEach(() => {
  events.clear();
  onRead = async () => {};
  coins = passes = item.stock_sold = item.coin_reward = 0;
  done = fail = false;
  filed = [];
  item.perk_slug = "vault_pass";
  from.mockImplementation((table: string) => {
    if (table === "stripe_webhook_events")
      return {
        insert: ({ event_id }: { event_id: string }) => {
          if (events.has(event_id)) return { error: { code: "23505" } };
          events.add(event_id);
          return {};
        },
        delete: () => ({ eq: (_: string, id: string) => events.delete(id) }),
      };
    if (table === "boss_audit_log") return { insert: async () => ({}) };
    if (table === "site_content")
      return {
        select: () => ({ like: () => ({ limit: () => ({ throwOnError: () => ({ data: [] }) }) }) }),
      };
    const query = {
      select: () => query,
      eq: () => query,
      in: async (_: string, refs: string[]) => ({
        data: refs.filter((r) => filed.includes(r)).map((reference) => ({ reference })),
        error: null,
      }),
      async maybeSingle() {
        const data = table === "store_items" ? item : coins || done ? {} : null;
        await onRead();
        return { data };
      },
      insert: () => {
        done = true;
      },
      update: () => {
        item.stock_sold++;
        return query;
      },
    };
    return query;
  });
  rpc.mockReset().mockImplementation((name, args) => {
    if (name === "credit_coin_transaction") {
      coins += args._amount;
      return { data: { credited: true } };
    }
    if (name === "grant_vault_pass") {
      if (!fail) passes++;
      return { data: !fail };
    }
    expect(name).toBe("fulfil_store_checkout");
    expect(args.p_reference).toBe("stripe:sandbox:store:checkout");
    if (fail) return { error: { message: "grant failed" } };
    if (done) return { data: false };
    coins ||= item.coin_reward;
    passes++;
    item.stock_sold++;
    done = true;
    return { data: true };
  });
});

it("releases the event after a failed grant and retries it", async () => {
  fail = true;
  await expect(deliver("first")).rejects.toThrow();
  expect(events.size).toBe(0);
  expect(done).toBe(false);
  fail = false;
  await expect(deliver("first")).resolves.toBe("done");
  expect([passes, item.stock_sold]).toEqual([1, 1]);
});

it("counts a checkout once across concurrent event IDs", async () => {
  let release!: () => void;
  const both = new Promise<void>((resolve) => {
    release = resolve;
  });
  let reads = 0;
  onRead = () => {
    if (++reads === 2) release();
    return both;
  };
  const first = deliver("first");
  await vi.waitFor(() => expect(reads).toBe(1));
  await Promise.all([first, deliver("second")]);
  expect([passes, item.stock_sold]).toEqual([1, 1]);
});

it("finishes the perk when only the coin credit exists", async () => {
  coins = item.coin_reward = 5;
  await deliver("retry");
  expect([coins, passes, item.stock_sold, done]).toEqual([5, 1, 1, true]);
});

it("retries a failed token save and only audits after a winning save", async () => {
  item.perk_slug = "signal_token:30";
  fail = true;
  await expect(deliver("token")).rejects.toThrow("Store token grant failed");
  expect(events.size).toBe(0);
  fail = false;
  await deliver("token");
  await deliver("repeat");
  expect(rpc).toHaveBeenCalledWith(
    "fulfil_store_checkout",
    expect.objectContaining({
      p_key: expect.stringMatching(/^copy\.key\./),
      p_value: expect.stringContaining('"userId":"buyer"'),
    }),
  );
  expect(from.mock.calls.filter(([table]) => table === "boss_audit_log")).toHaveLength(1);
  expect(item.stock_sold).toBe(1);
});

it("credits a coin pack when no payment is required and skips unpaid sessions", async () => {
  await deliver("waiting", "pack", "unpaid");
  expect(coins).toBe(0);
  await deliver("free", "pack", "no_payment_required");
  expect(coins).toBe(5);
});

it("keeps an early purchase under the reference it already has", async () => {
  filed = ["stripe:sandbox:checkout"];
  rpc.mockResolvedValue({ data: { credited: false, balance: 5 }, error: null });
  await processStripeEvent(
    {
      id: "early",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "checkout",
          metadata: { bundleId: "coins_custom", userId: "buyer", coins: "5" },
          payment_status: "no_payment_required",
        },
      },
    },
    "live",
  );
  expect(rpc).toHaveBeenLastCalledWith(
    "credit_coin_transaction",
    expect.objectContaining({ _reference: "stripe:sandbox:checkout" }),
  );
});
