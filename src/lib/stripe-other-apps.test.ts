// One Stripe account serves every OGSTREAMZ app: another app's events must grant nothing here and never
// reach OG B0T's books. Events with no label are OG B0T's own older purchases and work as before.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleEvent, otherAppOf } from "./stripe-events.server";

const m = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  sale: vi.fn(),
  sessions: vi.fn(),
  intent: vi.fn(),
  tokenOff: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: m.from, rpc: m.rpc },
}));
vi.mock("@/lib/ledgerly.server", () => ({
  syncSaleToLedgerly: m.sale,
  sendSaleToLedgerly: m.sale,
}));
vi.mock("@/lib/stripe.server", () => ({
  createStripeClient: () => ({
    checkout: { sessions: { list: m.sessions } },
    paymentIntents: { retrieve: m.intent },
  }),
}));
vi.mock("@/lib/copier-keys.server", () => ({ refundSignalToken: m.tokenOff }));

type Meta = Record<string, string>;
const send = (type: string, object: unknown) =>
  handleEvent({ id: "evt_1", type, data: { object } }, "live");
const checkout = (metadata: Meta) => ({
  id: "cs_live_1",
  payment_intent: "pi_1",
  payment_status: "paid",
  amount_total: 1500,
  metadata,
});
const coins = { userId: "buyer", bundleId: "custom", coins: "5" };
const untouched = () => {
  expect(m.from).not.toHaveBeenCalled();
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.sale).not.toHaveBeenCalled();
  expect(m.tokenOff).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  m.from.mockImplementation(() => {
    const q = {
      select: () => q,
      eq: () => q,
      in: async () => ({ data: [], error: null }),
      upsert: async () => ({ error: null }),
    };
    return q;
  });
  m.rpc.mockResolvedValue({ data: { credited: true, balance: 5 }, error: null });
});

describe("another app's events", () => {
  it.each([
    ["with nothing of ours on it", { app: "printme3d", order: "o1" }],
    ["even with our own field names on it", { app: "printme3d", ...coins }],
    [
      "even for a store item",
      { app: "padel", userId: "buyer", bundleId: "store:x", storeItemId: "x" },
    ],
  ])("ignores a sale %s", async (_, meta) => {
    await send("checkout.session.completed", checkout(meta as Meta));
    untouched();
  });

  it("ignores a plan", async () => {
    const plan = {
      id: "sub_1",
      status: "active",
      metadata: { app: "og_booking", userId: "buyer" },
    };
    await send("customer.subscription.created", plan);
    await send("customer.subscription.updated", plan);
    await send("customer.subscription.deleted", plan);
    untouched();
  });

  it.each([
    ["now", { parent: { subscription_details: { metadata: { app: "og_booking" } } } }],
    ["in older events", { subscription_details: { metadata: { app: "og_booking" } } }],
  ])("ignores a renewal, by its plan's label (%s)", async (_, label) => {
    const inv = {
      id: "in_1",
      billing_reason: "subscription_cycle",
      amount_paid: 900,
      metadata: {},
    };
    await send("invoice.paid", { ...inv, ...label });
    untouched();
  });

  it("ignores a refund, whose label is only on the checkout", async () => {
    m.sessions.mockResolvedValue({ data: [checkout({ app: "printme3d", userId: "buyer" })] });
    const refund = { id: "re_1", payment_intent: "pi_1", amount: 1500, status: "succeeded" };
    await send("refund.created", refund);
    expect(m.sessions).toHaveBeenCalledOnce();
    untouched();
  });

  it("ignores a refunded charge, labelled or not", async () => {
    const meta = { app: "printme3d", userId: "buyer", perkSlug: "signal_token:30" };
    m.sessions.mockResolvedValue({ data: [checkout(meta)] });
    m.intent.mockResolvedValue({ metadata: meta });
    const charge = {
      id: "ch_1",
      payment_intent: "pi_1",
      refunded: true,
      refunds: { data: [{ id: "re_1", amount: 1500, status: "succeeded" }] },
    };
    await send("charge.refunded", { ...charge, metadata: meta });
    expect(m.sessions).not.toHaveBeenCalled();
    await send("charge.refunded", { ...charge, metadata: {} });
    expect(m.intent).toHaveBeenCalledOnce();
    untouched();
  });
});

describe.each([
  ["labelled og_bot", { app: "og_bot" }],
  ["with no label", {}],
])("OG B0T's own events, %s", (_, label) => {
  it("credits and books a sale", async () => {
    await send("checkout.session.completed", checkout({ ...label, ...coins }));
    expect(m.rpc).toHaveBeenCalledWith(
      "credit_coin_transaction",
      expect.objectContaining({ _user_id: "buyer", _amount: 5 }),
    );
    expect(m.sale).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 15, externalId: "cs_live_1" }),
    );
  });

  it("books a renewal", async () => {
    await send("invoice.paid", {
      id: "in_1",
      billing_reason: "subscription_cycle",
      amount_paid: 900,
      parent: { subscription_details: { metadata: label } },
    });
    expect(m.sale).toHaveBeenCalledWith(expect.objectContaining({ amount: 9 }));
  });

  it("takes a refund back", async () => {
    m.sessions.mockResolvedValue({ data: [checkout({ ...label, ...coins })] });
    await send("refund.created", {
      id: "re_1",
      payment_intent: "pi_1",
      amount: 1500,
      status: "succeeded",
    });
    expect(m.rpc).toHaveBeenCalledWith("clawback_stripe_purchase", expect.anything());
    expect(m.sale).toHaveBeenCalledWith(
      expect.objectContaining({ amount: -15, externalId: "refund_re_1" }),
    );
  });
});

it("reads the label like the hub does", () => {
  expect(otherAppOf(undefined)).toBeNull();
  expect(otherAppOf({ metadata: null })).toBeNull();
  expect(otherAppOf({ metadata: { app: "" } })).toBeNull();
  expect(otherAppOf({ metadata: { app: "og_bot" } })).toBeNull();
  expect(otherAppOf({ metadata: { app: "printme3d" } })).toBe("printme3d");
});
