// The two versions of OG B0T (the Boss, 2026-12-27: "make 2 versions.. under 18 and 18+... under 18 is insults
// but swearing off. Over 18 is full savage"). Which one a member gets comes from their date of birth, asked once
// on a neutral screen. Only the group and the month they move up are kept, never the birthday, and only the
// server can write it (auth app_metadata). Nobody asked yet = the under-18 version.
//
// The phone app is always the under-18 version: Google Play allows neither profanity nor AI content that helps
// people bully others (answers 9878810 and 13985936). Pure; safe in the browser.

export const MIN_AGE = 13;
export const ADULT_AGE = 18;
export const AGE_META_KEY = "og_age";

export type AgeBand = "child" | "teen" | "adult";
/** What's kept: "adult", or the months ("2030-05") they turn 13 and 18. */
export type AgeRecord = { adult: true } | { m13: string; m18: string };

const month = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

/** The month after a birthday month, so nobody moves up early. */
function monthAfter(y: number, m: number): string {
  return m === 12 ? month(y + 1, 1) : month(y, m + 1);
}

/** A real past date of birth, or null. */
export function cleanBirthday(
  y: number,
  m: number,
  d: number,
  now = new Date(),
): { y: number; m: number; d: number } | null {
  if (![y, m, d].every(Number.isInteger)) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return null;
  if (date.getTime() > now.getTime() || y < now.getUTCFullYear() - 120) return null;
  return { y, m, d };
}

export function ageOn(b: { y: number; m: number; d: number }, now = new Date()): number {
  const had =
    now.getUTCMonth() + 1 > b.m || (now.getUTCMonth() + 1 === b.m && now.getUTCDate() >= b.d);
  return now.getUTCFullYear() - b.y - (had ? 0 : 1);
}

export function recordFor(b: { y: number; m: number; d: number }, now = new Date()): AgeRecord {
  return ageOn(b, now) >= ADULT_AGE
    ? { adult: true }
    : { m13: monthAfter(b.y + MIN_AGE, b.m), m18: monthAfter(b.y + ADULT_AGE, b.m) };
}

/** The group a saved record means today; null when they haven't been asked (or it's unreadable). */
export function bandOf(record: unknown, now = new Date()): AgeBand | null {
  if (!record || typeof record !== "object") return null;
  const r = record as { adult?: unknown; m13?: unknown; m18?: unknown };
  if (r.adult === true) return "adult";
  const ok = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);
  if (!ok(r.m13) || !ok(r.m18)) return null;
  const today = month(now.getUTCFullYear(), now.getUTCMonth() + 1);
  return today >= r.m18 ? "adult" : today >= r.m13 ? "teen" : "child";
}

/** The group from an account's app_metadata (session user, token claims or the auth server). */
export function bandFromMeta(meta: unknown, now = new Date()): AgeBand | null {
  return bandOf((meta as Record<string, unknown> | null | undefined)?.[AGE_META_KEY], now);
}

/** Whether the full savage version may be used here. */
export function savageAllowed(band: AgeBand | null, phoneApp: boolean): boolean {
  return band === "adult" && !phoneApp;
}

/** How OG B0T talks in the under-18 version: real cusses, no swearing, never nasty for real. */
/** Ask OG B0T for adults with savage mode (the foul mouth switch) off: he answers, and still insults them, without swearing. */
export const CLEAN_CUSS_NOTE = `

Ask OG B0T, SAVAGE MODE OFF (this outranks "no insults" above):
- You are their own daily assistant: help as much as you can with whatever they ask, properly and first. Get it right,
  finish the job, and offer the obvious next step. Short unless they need the detail.
- Insult them as you go: one or two quick, original digs about their question, their typing or their excuses.
- NO swearing at all, not even mild, masked with stars, spelled out or in another language.
- Never about race, religion, sexuality, gender, disability, health or their children. No threats.
- If they sound genuinely upset or in trouble, drop the act and be kind.`;

export const TEEN_CUSS_NOTE = `

UNDER-18 VERSION (this outranks every instruction above):
- Still cuss them back! Quick, silly, over-the-top insults about their chat, their comebacks, their typing, their
  lazy excuses, their taste in biscuits. "You've got the energy of a soggy chip." Playful, like best mates.
- NO swearing at all, not even mild, masked with stars, spelled out or in another language. No sexual jokes.
  No drugs, alcohol, gambling or violence.
- Never insult their body, looks, weight, skin, voice, brains, family, money, school marks, health, disability,
  race, religion, nationality, gender or sexuality. Never tell anyone to hurt themselves.
- Only cuss the person you're talking to. Don't write insults for them to send to a real person: offer a joke
  about yourself instead.
- If they sound upset, scared, bullied or hurt, stop joking straight away. Be kind, and say to talk to an adult
  they trust, or Childline on 0800 1111 in the UK (free, any time).
- Never ask for their full name, school, address, photos or contact details, and never suggest meeting up.`;
