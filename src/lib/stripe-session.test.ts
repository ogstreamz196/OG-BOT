import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  countsOnThisSite,
  planStillRunning,
  purchaseReference,
  sessionEnv,
  siteStripeEnv,
} from "./stripe-session.server";

const site = (key?: string) => vi.stubEnv("VITE_STRIPE_PUBLISHABLE_KEY", key ?? "");
beforeEach(() => site("pk_live_x"));
afterEach(() => vi.unstubAllEnvs());

const ledger = (refs: string[], fail = false) => ({
  from: () => ({
    select: () => ({
      eq: () => ({
        in: async (_c: string, wanted: string[]) =>
          fail
            ? { data: null, error: { message: "down" } }
            : {
                data: refs.filter((r) => wanted.includes(r)).map((reference) => ({ reference })),
                error: null,
              },
      }),
    }),
  }),
});

it("uses the site's own payment kind, whatever the browser says", () => {
  expect(siteStripeEnv("sandbox")).toBe("live");
  site("pk_test_x");
  expect(siteStripeEnv("live")).toBe("sandbox");
  expect(() => siteStripeEnv("other")).toThrow();
});

it("reads the label from Stripe's record", () => {
  expect(sessionEnv({ id: "cs_test_1", livemode: true })).toBe("live");
  expect(sessionEnv({ id: "cs_live_1" })).toBe("live");
  expect(sessionEnv({ id: "cs_test_1" })).toBe("sandbox");
  expect(() => sessionEnv({ id: "x" })).toThrow();
});

it("never counts a test payment on a site that takes real cards", () => {
  expect(countsOnThisSite({ id: "cs_test_1", livemode: false })).toBe(false);
  expect(countsOnThisSite({ id: "cs_live_1", livemode: true })).toBe(true);
  site("pk_test_x");
  expect(countsOnThisSite({ id: "cs_test_1", livemode: false })).toBe(true);
});

it("keeps one reference per purchase, including early ones", async () => {
  expect(await purchaseReference(ledger([]), "cs_live_1", "live")).toBe("stripe:live:cs_live_1");
  expect(await purchaseReference(ledger(["stripe:sandbox:cs_live_1"]), "cs_live_1", "live")).toBe(
    "stripe:sandbox:cs_live_1",
  );
  expect(
    await purchaseReference(
      ledger(["stripe:sandbox:cs_live_1", "stripe:live:cs_live_1"]),
      "cs_live_1",
      "live",
    ),
  ).toBe("stripe:live:cs_live_1");
  await expect(purchaseReference(ledger([], true), "cs_live_1", "live")).rejects.toThrow();
});

it("only a running plan gives PRO", async () => {
  const stripe = (status: string) => ({ subscriptions: { retrieve: async () => ({ status }) } });
  expect(await planStillRunning(stripe("active"), { subscription: "sub_1" })).toBe(true);
  expect(await planStillRunning(stripe("trialing"), { subscription: { id: "sub_1" } })).toBe(true);
  expect(await planStillRunning(stripe("canceled"), { subscription: "sub_1" })).toBe(false);
  expect(await planStillRunning(stripe("active"), {})).toBe(false);
});
