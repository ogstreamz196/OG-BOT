import { sha256 } from "./scramble";

// Single source of truth for masking the dev/owner identity in the UI and
// in backend payloads. The Boss's real email must never leak, so only a
// scrambled copy is kept here (the pages load this file) — everywhere it appears (lists, chat context, profile hooks) it is
// replaced with a generic "Developer" handle.

const DEV_ACCOUNT = "b34d57d234870d5005b8b531d75ed04bd218190c2d81ac9b210a611e3a993dac";
export const DEV_DISPLAY_NAME = "Developer";
export const DEV_EMAIL_MASK = "developer@local";

export function isDevEmail(email?: string | null): boolean {
  return !!email && sha256(`og-dev:${email.trim().toLowerCase()}`) === DEV_ACCOUNT;
}

export type MaskableProfile = {
  email?: string | null;
  display_name?: string | null;
};

/**
 * Return a copy of the profile-like object with the dev's identity masked.
 * Safe to pass null/undefined.
 */
export function maskDevIdentity<T extends MaskableProfile>(profile: T): T;
export function maskDevIdentity<T extends MaskableProfile>(profile: T | null): T | null;
export function maskDevIdentity<T extends MaskableProfile>(
  profile: T | null | undefined,
): T | null | undefined;
export function maskDevIdentity<T extends MaskableProfile>(
  profile: T | null | undefined,
): T | null | undefined {
  if (!profile) return profile;
  if (!isDevEmail(profile.email)) return profile;
  const current = (profile.display_name ?? "").trim();
  // Preserve any custom display name the dev has set for themselves; only
  // fall back to the generic "Developer" label when nothing meaningful is set.
  const hasCustomName =
    current.length > 0 &&
    !isDevEmail(current) &&
    current.toLowerCase() !== DEV_EMAIL_MASK.toLowerCase();
  return {
    ...profile,
    email: DEV_EMAIL_MASK,
    display_name: hasCustomName ? profile.display_name : DEV_DISPLAY_NAME,
  };
}
