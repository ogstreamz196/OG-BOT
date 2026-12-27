// Savage Pass (the Boss, 2026-12-27: "monetise usage of og cash everywhere"): 24 hours of OG B0T's Foul Mouth for
// a member who isn't PRO. 18+ and the website only (age-mode.ts). PRO already includes it. Pure part.
export const SAVAGE_PASS_COST = 5;
export const SAVAGE_PASS_HOURS = 24;
const HOURS_MS = SAVAGE_PASS_HOURS * 3_600_000;

/** When a pass bought at `boughtAt` runs out, or null if it already has. */
export function passUntil(boughtAt: string | null | undefined, now = Date.now()): number | null {
  const at = boughtAt ? new Date(boughtAt).getTime() : NaN;
  return Number.isFinite(at) && at + HOURS_MS > now ? at + HOURS_MS : null;
}

/** The two days a pass that's still running could have been bought on (UTC). */
export function passDays(now = Date.now()): [string, string] {
  const day = (t: number) => new Date(t).toISOString().slice(0, 10);
  return [day(now), day(now - 86_400_000)];
}
