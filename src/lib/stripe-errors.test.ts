import { expect, it } from "vitest";
import { createStripeClient, getStripeErrorMessage, PAYMENTS_OFF_MESSAGE } from "./stripe.server";

it("a missing payment key never shows its name to a buyer", () => {
  const was = process.env.STRIPE_SECRET_KEY;
  const live = process.env.STRIPE_LIVE_API_KEY;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_LIVE_API_KEY;
  try {
    createStripeClient("live");
    throw new Error("should have failed");
  } catch (e) {
    expect(getStripeErrorMessage(e)).toBe(PAYMENTS_OFF_MESSAGE);
  } finally {
    if (was !== undefined) process.env.STRIPE_SECRET_KEY = was;
    if (live !== undefined) process.env.STRIPE_LIVE_API_KEY = live;
  }
  expect(getStripeErrorMessage(new Error("Your card was declined."))).toBe(
    "Your card was declined.",
  );
});
