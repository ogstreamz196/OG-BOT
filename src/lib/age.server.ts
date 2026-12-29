// A member's age group on the server (age-mode.ts). Kept in the account's app_metadata, which only the server's
// own key can write, so nobody can change it from their browser.
import { bandFromMeta, type AgeBand, type AgeRecord } from "./age-mode";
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

/**
 * Saves their group once. "locked" when one is already saved. One database step (supabase/hub/12_save_age_once.sql),
 * so two tabs answering at the same moment can't both win.
 */
export async function saveAge(
  admin: any,
  userId: string,
  record: AgeRecord,
): Promise<"saved" | "locked"> {
  const { data, error } = await admin.rpc("save_age_once", { p_user: userId, p_record: record });
  if (error || (data !== "saved" && data !== "locked"))
    throw new Error("Couldn't save that. Try again.");
  forgetCached(`age-band:${userId}`);
  return data;
}
