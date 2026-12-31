// What stays out of the phone apps (the Boss's rule, 2026-11-03, for every
// app: "keep signals, the vault and anything that makes compliance difficult
// out of the Android build, without breaking the website"). The apps load the
// live site, so each feature checks for the app at runtime (useIsNativeApp /
// Capacitor.isNativePlatform) and hides itself there; the website is unchanged.
//
// Out of the apps:
// - Trading: OG Signals, signal cards, market calls, brokers, copy trading,
//   MT5 (Google Play financial-services and App Store rules).
// - OG VAULT / Vault Pass: IPTV logins and installing apps outside the store
//   (Play's device-and-network-abuse and unauthorised-streaming rules).
// - Paying for digital goods outside the store's own billing (Stripe):
//   in the apps every purchase goes through RevenueCat (Google Play Billing).

/**
 * Pages that are website-only (the Boss, 2026-11-22: "make sure the Android
 * and iOS side don't contain anything which could breach compliance rules"):
 * trading signals, the OG SIGNAL BOT (copier) and the Boss's Signals Control
 * Room (trading switches, copier tokens, MT5). Each redirects in the apps and
 * links to it are left out there.
 */
export const NATIVE_HIDDEN_PATHS = [
  "/signals",
  "/copier",
  "/results",
  "/admin/signals",
  "/bots",
] as const;

/** Whether a link to this page is shown here (the website shows everything). Pure. */
export function pathAllowed(to: string | null | undefined, native: boolean): boolean {
  if (!native || !to) return true;
  return !(NATIVE_HIDDEN_PATHS as readonly string[]).includes(to);
}

/** Store items that are never sold in the phone apps (by slug). */
export const NATIVE_HIDDEN_STORE_ITEMS = ["og-vip-pass", "og-signal-bot-token"] as const;

/** Whether a store item is shown here (the website shows everything). Pure. */
export function storeItemAllowed(
  slug: string | null | undefined,
  native: boolean,
  /** Its O.G CA$H price. Null means card only, which the apps can't sell. */
  coinPrice?: number | null,
): boolean {
  if (!native) return true;
  if (coinPrice === null) return false;
  return !(NATIVE_HIDDEN_STORE_ITEMS as readonly string[]).includes(slug ?? "");
}
