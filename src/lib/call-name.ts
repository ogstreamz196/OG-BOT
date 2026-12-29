// "What shall we call you?" (the Boss, 2026-12-29: every new user gets asked). The answer is their username: the name
// the 0G F0RUM shows and OG B0T uses.
import { hasRealEmail } from "./setup-steps";

/** Accounts made from this day on are asked, however they joined. */
export const ASKED_SINCE = "2026-12-29";

/** Letters and at least one number, letters/numbers only, 5–30 chars. */
export function isValidUsername(v: string) {
  return /^[A-Za-z0-9]{5,30}$/.test(v) && /[A-Za-z]/.test(v) && /\d/.test(v);
}

const emailPart = (email: string | null | undefined) =>
  hasRealEmail(email) ? email!.split("@")[0]!.toLowerCase() : "";

/**
 * Any name turned into a username: "Sam" becomes "Sam482". Null when there are no letters to use. Never the first
 * part of their email address, which the 0G F0RUM would hide.
 */
export function usernameFrom(typed: string, seed: string, email?: string | null): string | null {
  const base = typed
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 27);
  if (!/[A-Za-z]/.test(base)) return null;
  if (isValidUsername(base) && base.toLowerCase() !== emailPart(email)) return base;
  let n = 0;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) % 900;
  return (base + String(n + 100)).padEnd(5, "0");
}

type Member = {
  is_anonymous?: boolean;
  created_at?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
};

export function isNewMember(user: Member | null | undefined): boolean {
  return !!user && !user.is_anonymous && (user.created_at ?? "") >= ASKED_SINCE;
}

/** Null while the saved name is still loading. */
export function needsCallName(
  user: Member | null | undefined,
  savedName: string | null | undefined,
  loaded: boolean,
): boolean | null {
  if (!user || user.is_anonymous) return false;
  if (isNewMember(user) && !user.user_metadata?.["name_asked"]) return loaded ? true : null;
  const meta = user.app_metadata as { provider?: string; providers?: string[] } | undefined;
  // Google and Apple members have always needed a username.
  const social = ["google", "apple"].some(
    (p) => meta?.provider === p || (meta?.providers ?? []).includes(p),
  );
  if (!social) return false;
  return loaded ? !isValidUsername(savedName ?? "") : null;
}
