import { isPhoneApp } from "@/lib/store-view";
import { loadStripe, type Stripe } from "@stripe/stripe-js";

type StripeEnv = "sandbox" | "live";

// Own-account (hard-wired) Stripe key takes priority over any managed/workspace token.
const clientToken = (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN) as string | undefined;

/** True when a Stripe publishable key is configured. False = payments disconnected. */
export function arePaymentsEnabled(): boolean {
  // Google Play policy: no card checkout for digital goods inside the Android/iOS app.
  if (isPhoneApp()) return false;
  return true;
}

function paymentsEnvironment(): StripeEnv {
  if (clientToken?.startsWith("pk_test_")) return "sandbox";
  if (clientToken?.startsWith("pk_live_")) return "live";
  throw new Error(
    "Payments are currently disconnected. Reconnect a payment provider to enable purchases.",
  );
}

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    paymentsEnvironment();
    stripePromise = loadStripe(clientToken as string);
  }
  return stripePromise;
}

export function getStripeEnvironment(): StripeEnv {
  return paymentsEnvironment();
}
