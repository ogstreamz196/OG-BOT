// Members move to the OGSTREAMZ hub's database by themselves (the Boss, 2026-12-04: "users move over to
// new database organically and new users on new database"). In a sub app with features.hubAccounts (OG
// Signals), every successful sign-in and every new account is also sent to the hub's auth bridge
// (SUB-APPS/hub/auth-bridge.md): it checks the password with OG B0T and makes the same account in the hub
// the first time, so old members and new ones end up in the hub without a bulk copy. Best effort: it never
// waits, never shows anything and never stops anyone signing in.

/** The hub's sign-in bridge (public: it needs no key, and answers CORS for any site). */
export const HUB_AUTH_BRIDGE =
  "https://zqwngcndkxgxuwqyxihi.supabase.co/functions/v1/ogstreamz-auth-bridge";

/** Whether this login should be copied to the hub. Pure. */
export function shouldMoveToHub(
  app: { features: { hubAccounts?: boolean } } | null | undefined,
  identifier: string,
  password: string,
): boolean {
  return !!app?.features.hubAccounts && identifier.trim().length >= 3 && password.length >= 6;
}

/** Sends this login to the hub (fire and forget). */
export function moveToHub(identifier: string, password: string): void {
  try {
    void fetch(HUB_AUTH_BRIDGE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: identifier.trim(), password }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* offline or blocked: they're copied next time they sign in */
  }
}
