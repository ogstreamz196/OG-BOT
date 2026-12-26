import { describe, expect, it } from "vitest";
import { planStorePurchases, proChange } from "./store-purchases";

const NOW = Date.parse("2026-12-26T12:00:00Z");
const LATER = "2027-01-26T12:00:00.000Z";
const EARLIER = "2026-12-01T12:00:00.000Z";

describe("what a member bought in the phone apps", () => {
  it("credits each coin pack once per purchase, and ignores products that aren't coins", () => {
    const plan = planStorePurchases(
      {
        non_subscriptions: {
          coins_50: [{ id: "a" }, { id: "b" }],
          coins_600: [{ store_transaction_id: "GPA.1" }],
          track_unlock_99p: [{ id: "c" }],
          coins_100: [{}],
        },
      },
      NOW,
    );
    expect(plan.coins).toEqual([
      { reference: "rc:a", bundleId: "coins_50" },
      { reference: "rc:b", bundleId: "coins_50" },
      { reference: "rc:GPA.1", bundleId: "coins_600" },
    ]);
    expect(plan.pro).toBeNull();
  });

  it("PRO runs to the store's end date, through a grace period, and not after a refund or the end", () => {
    const sub = (s: object, id = "og_vip_monthly:ogvipregular") =>
      planStorePurchases({ subscriptions: { [id]: s } }, NOW);
    expect(sub({ expires_date: LATER }).pro).toEqual({ until: LATER, yearly: false });
    expect(sub({ expires_date: LATER }, "og_vip_yearly:ogvipyearly").pro?.yearly).toBe(true);
    expect(sub({ expires_date: EARLIER }).pro).toBeNull();
    expect(sub({ expires_date: EARLIER, grace_period_expires_date: LATER }).pro?.until).toBe(LATER);
    expect(sub({ expires_date: LATER, refunded_at: EARLIER })).toMatchObject({
      pro: null,
      refundedUntil: [LATER],
    });
    expect(sub({ expires_date: LATER }, "something_else").pro).toBeNull();
    expect(planStorePurchases(null, NOW)).toEqual({ coins: [], pro: null, refundedUntil: [] });
  });
});

describe("the member's PRO", () => {
  const running = { pro: { until: LATER, yearly: false }, refundedUntil: [] };
  const none = { pro: null, refundedUntil: [] };
  it("is switched on or extended, never shortened", () => {
    expect(proChange(running, null)).toEqual({ set: LATER });
    expect(proChange(running, { expiresAt: EARLIER })).toEqual({ set: LATER });
    expect(proChange(running, { expiresAt: "2028-01-01T00:00:00Z" })).toBeNull();
    expect(proChange(running, { expiresAt: "2027-01-26T12:00:00+00:00" })).toBeNull();
  });
  it("without an end date is never touched (the Boss's gift, or a card plan)", () => {
    expect(proChange(running, { expiresAt: null })).toBeNull();
    expect(proChange({ pro: null, refundedUntil: [LATER] }, { expiresAt: null })).toBeNull();
  });
  it("is taken back only when the refunded plan is what gave it", () => {
    const refunded = { pro: null, refundedUntil: [LATER] };
    expect(proChange(refunded, { expiresAt: LATER })).toEqual({ remove: true });
    expect(proChange(refunded, { expiresAt: "2027-06-01T00:00:00Z" })).toBeNull();
    expect(proChange(refunded, null)).toBeNull();
    expect(proChange(none, { expiresAt: LATER })).toBeNull();
  });
});
