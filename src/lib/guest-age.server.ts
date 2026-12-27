// A visitor without an account has no saved age, so the server hands them a signed pass when they give an adult date of
// birth. The Battle Zone's public pages ask for that pass, not for the page's word that they're 18+.
import { createHmac, timingSafeEqual } from "crypto";

export const GUEST_PASS_MS = 90 * 86_400_000;

const sign = (guestId: string, until: string) =>
  createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")
    .update(`guest-adult:${guestId}:${until}`)
    .digest("hex");

export function guestPass(guestId: string, now = Date.now()): string {
  const until = String(now + GUEST_PASS_MS);
  return `${until}.${sign(guestId, until)}`;
}

/** Only this visitor's own pass, unchanged and in date. */
export function guestPassOk(guestId: string, pass: unknown, now = Date.now()): boolean {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(typeof pass === "string" ? pass : "");
  if (!m || Number(m[1]) <= now) return false;
  return timingSafeEqual(Buffer.from(m[2]), Buffer.from(sign(guestId, m[1])));
}
