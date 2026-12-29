// Whose Google accounts are the Boss's (the Boss, 2026-12-28: "from now when i say me.. lets add them gmails automatically a
// dev access"). Server only: a page may hold a scrambled one (dev-identity.ts), never these.
export const BOSS_ACCOUNT = "ogstreamz196@gmail.com";
/** The main account first: OG B0T in the Boss's messenger talks to that one. */
export const OWNERS = [
  BOSS_ACCOUNT,
  "ogbot196@gmail.com",
  "faiyaz196@gmail.com",
  "ogbot007@gmail.com",
];

/** A confirmed Google sign-in of one of them. An address that was only typed in never counts. */
export function ownerClaims(claims: Record<string, unknown>): boolean {
  const app = claims.app_metadata as { providers?: unknown } | null | undefined;
  return (
    Array.isArray(app?.providers) &&
    app.providers.includes("google") &&
    OWNERS.includes(String(claims.email ?? "").toLowerCase())
  );
}
