// Who gets OG B0T's foul mouth, the same on the website and Telegram: VIPs
// and staff, anyone on a VIP trial, and every signed-in member while the
// Boss's free-access promo is on. It's on by default for them; their own
// switch (user_preferences.foul_mouth) turns it off.
import { clampFoulLevel } from "./foul-level";
import { cached } from "./server-cache";

type Row = { key: string; value: unknown };

/** Whether the free-access promo is on (and not past its optional end). */
export function freeAccessOn(rows: Row[], now = Date.now()): boolean {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const raw = map.get("free_access_all");
  const exp = map.get("free_access_expires_at");
  const expired = typeof exp === "string" && exp ? new Date(exp).getTime() <= now : false;
  return (raw === true || raw === "true") && !expired;
}

/** Roles that always get the foul mouth: PRO ("vip" in code), the Boss and the developers. */
export const FOUL_ROLES = ["vip", "admin", "boss", "dev"] as const;

/**
 * Who may use OG B0T's foul mouth: PRO members, the Boss and developers,
 * anyone on the free trial, and everyone while free access is on. The one
 * rule for the website chat and Telegram. Pure.
 */
export function foulAllowed(
  roles: readonly string[],
  trialEndsAt: string | null | undefined,
  freeAccess: boolean,
  now = Date.now(),
): boolean {
  const onTrial = !!trialEndsAt && new Date(trialEndsAt).getTime() > now;
  return FOUL_ROLES.some((r) => roles.includes(r)) || onTrial || freeAccess;
}

export type FoulAccess = {
  /** May use the foul mouth at all. */
  allowed: boolean;
  /** Allowed and switched on (the default). */
  on: boolean;
};

export async function foulAccess(admin: any, userId: string, roles: string[]): Promise<FoulAccess> {
  const { ageBand } = await import("./age.server");
  const { savagePassUntil } = await import("./savage-pass.server");
  const [settings, profile, pref, band, pass] = await Promise.all([
    cached("free-access-flags", 30_000, async () => {
      const { data } = await admin
        .from("app_settings")
        .select("key, value")
        .in("key", ["free_access_all", "free_access_expires_at"]);
      return (data ?? []) as Row[];
    }),
    admin.from("profiles").select("vip_trial_ends_at").eq("id", userId).maybeSingle(),
    admin.from("user_preferences").select("foul_mouth").eq("user_id", userId).maybeSingle(),
    ageBand(admin, userId),
    savagePassUntil(admin, userId),
  ]);
  // Under 18: never (age-mode.ts). Not asked yet: Telegram keeps its own rule until they open the website.
  if (band === "teen" || band === "child") return { allowed: false, on: false };
  const trialEnds = (profile.data as { vip_trial_ends_at?: string | null } | null)
    ?.vip_trial_ends_at;
  const allowed =
    foulAllowed(roles, trialEnds, freeAccessOn(settings)) || (band === "adult" && !!pass);
  const choice = (pref.data as { foul_mouth?: boolean } | null)?.foul_mouth;
  return { allowed, on: allowed && (choice ?? true) };
}

/** The member's own savage level (foul-level.ts). 1, today's savage, when unknown. Never throws. */
export async function foulLevelFor(admin: any, userId: string | null | undefined): Promise<number> {
  if (!userId) return 1;
  try {
    return await cached(`foul-level:${userId}`, 15_000, async () => {
      const { data } = await admin
        .from("user_preferences")
        .select("foul_level")
        .eq("user_id", userId)
        .maybeSingle();
      return clampFoulLevel((data as { foul_level?: number } | null)?.foul_level);
    });
  } catch {
    return 1;
  }
}

/** Flips the member's own foul-mouth switch. */
export async function setFoulMouth(admin: any, userId: string, on: boolean): Promise<void> {
  const { error } = await admin
    .from("user_preferences")
    .upsert({ user_id: userId, foul_mouth: on }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}
