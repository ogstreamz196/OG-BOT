/* eslint-disable @typescript-eslint/no-explicit-any -- shared by two client versions */
/**
 * Keeping a finished song safe while a new version of it is being made.
 *
 * Starting a new version clears the song's audio, so a failed or stopped run
 * used to leave the member with nothing, even on a song they'd paid for. The
 * old version is now noted on the song first (retry_payload.previous) and put
 * back when the run is over without a result. Its files are only ever
 * overwritten by a new version that worked.
 *
 * supabase/functions/_shared/last-version.ts is an identical copy for the edge
 * functions (a test checks they match).
 */

export type LastVersion = {
  audio_path: string | null;
  sample_path: string | null;
  stream_audio_url?: string | null;
  cover_url?: string | null;
  suno_task_id?: string | null;
};

/** Saved on the song when its last version comes back, so screens don't call it a new track. */
export const RESTORED_NOTE = "The new version didn't work out, so your last version is back.";

export const wasRestored = (song: { error_message?: string | null } | null | undefined) =>
  song?.error_message === RESTORED_NOTE;

/** The version to hold on to before a new run: the finished one, or the one already being held. */
export function versionToKeep(song: Record<string, any> | null | undefined): LastVersion | null {
  if (!song) return null;
  if (song.status !== "completed") return song.retry_payload?.previous ?? null;
  if (!song.audio_path && !song.sample_path) return null;
  return {
    audio_path: song.audio_path ?? null,
    sample_path: song.sample_path ?? null,
    stream_audio_url: song.stream_audio_url ?? null,
    cover_url: song.cover_url ?? null,
    suno_task_id: song.suno_task_id ?? null,
  };
}

/** What to send the music engine again: the saved request without our own note. */
export function engineRequest(saved: Record<string, any> | null | undefined): Record<string, any> {
  const { previous: _previous, ...request } = saved ?? {};
  return request;
}

/** Songs that failed before versions were kept: their files are still at the usual place. */
async function findOldFiles(admin: any, song: Record<string, any>): Promise<LastVersion | null> {
  if (!song.completed_at) return null;
  const exists = async (path: string) => {
    const { data, error } = await admin.storage.from("song-files").createSignedUrl(path, 60);
    return !error && data?.signedUrl ? path : null;
  };
  const base = `${song.user_id}/${song.id}`;
  const [audio_path, sample_path] = await Promise.all([
    exists(`${base}.mp3`),
    exists(`${base}.sample.mp3`),
  ]);
  return audio_path || sample_path ? { audio_path, sample_path } : null;
}

/** Puts a failed song's last version back. True when it did; never throws. */
export async function restoreLastVersion(admin: any, songId: string): Promise<boolean> {
  try {
    const { data: song, error } = await admin
      .from("songs")
      .select("id, user_id, status, completed_at, retry_payload")
      .eq("id", songId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (song?.status !== "failed") return false;
    const last = versionToKeep(song) ?? (await findOldFiles(admin, song));
    if (!last) return false;
    const { data: restored, error: saveError } = await admin
      .from("songs")
      .update({
        suno_task_id: null,
        ...last,
        status: "completed",
        failure_class: null,
        next_retry_at: null,
        error_message: RESTORED_NOTE,
      })
      .eq("id", songId)
      // A retry that has just started wins; its own result settles the song.
      .eq("status", "failed")
      .select("id")
      .maybeSingle();
    if (saveError) throw new Error(saveError.message);
    return !!restored;
  } catch (e) {
    console.error("Last version couldn't be put back", songId, (e as Error).message);
    return false;
  }
}
