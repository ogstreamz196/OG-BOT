// A member's age group on the server (age-mode.ts). Kept in the account's app_metadata, which only the server's
// own key can write, so nobody can change it from their browser.
import { AGE_META_KEY, bandFromMeta, type AgeBand, type AgeRecord } from "./age-mode";
import { cached, forgetCached } from "./server-cache";

/** Their group, or null when they haven't been asked or it can't be read (= the under-18 version). */
export async function ageBand(
  admin: any,
  userId: string | null | undefined,
): Promise<AgeBand | null> {
  if (!userId) return null;
  try {
    return await cached(`age-band:${userId}`, 30_000, async () => {
      const { data, error } = await admin.auth.admin.getUserById(userId);
      if (error) throw new Error(error.message);
      return bandFromMeta(data?.user?.app_metadata);
    });
  } catch (e) {
    console.warn("age band unreadable", (e as Error).message);
    return null;
  }
}

/** Saves their group once. "locked" when one is already saved. */
export async function saveAge(
  admin: any,
  userId: string,
  record: AgeRecord,
): Promise<"saved" | "locked"> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) throw new Error("Couldn't save that. Try again.");
  if (bandFromMeta(data.user.app_metadata)) return "locked";
  const { error: saveError } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...data.user.app_metadata, [AGE_META_KEY]: record },
  });
  if (saveError) throw new Error("Couldn't save that. Try again.");
  forgetCached(`age-band:${userId}`);
  return "saved";
}
