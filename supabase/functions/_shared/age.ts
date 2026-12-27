// 18+ or not, for the song functions. The same rule as src/lib/age-mode.ts: the group sits in app_metadata
// (server-written), and no answer means the under-18 version.
/* eslint-disable @typescript-eslint/no-explicit-any -- no remote import, so the website tests can load this file */

export function adultMeta(meta: unknown, now = new Date()): boolean {
  const r = (meta as Record<string, unknown> | null | undefined)?.og_age as
    | { adult?: unknown; m18?: unknown }
    | undefined;
  if (r?.adult === true) return true;
  if (typeof r?.m18 !== "string" || !/^\d{4}-\d{2}$/.test(r.m18)) return false;
  return now.toISOString().slice(0, 7) >= r.m18;
}

/** Reads the account when only its id is known (the background worker). Unreadable = not 18+. */
export async function isAdult(
  admin: any,
  user: { id: string; app_metadata?: unknown },
): Promise<boolean> {
  if (user.app_metadata) return adultMeta(user.app_metadata);
  try {
    const { data } = await admin.auth.admin.getUserById(user.id);
    return adultMeta(data.user?.app_metadata);
  } catch {
    return false;
  }
}
