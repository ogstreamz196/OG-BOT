import { createServerFn } from "@tanstack/react-start";
import { isExplicitSong } from "./explicit-songs";
import { z } from "zod";

export type PublicSharedTrack = {
  id: string;
  title: string;
  lyrics: string | null;
  audioUrl: string;
  /** The track's cover art, when it has one. */
  coverUrl?: string | null;
  /** Being remade after an edit: no audio yet, the page checks back. */
  pending?: boolean;
};

export const getPublicSharedTrack = createServerFn({ method: "GET" })
  .validator((data) => z.object({ songId: z.string().max(200) }).parse(data))
  .handler(async ({ data }): Promise<PublicSharedTrack | null> => {
    // A mistyped or cut-off link is a track we can't find, not a server error.
    if (!z.string().uuid().safeParse(data.songId).success) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: song, error } = await supabaseAdmin
      .from("songs")
      .select("id,title,lyrics,audio_path,drive_audio_id,status,is_public,revealed,cover_url")
      .eq("id", data.songId)
      .eq("is_public", true)
      .neq("revealed", false)
      .maybeSingle();

    if (error || !song) return null;
    // An edit re-makes the track in place: the link works again in a minute or two.
    if (song.status === "pending" || song.status === "processing") {
      return {
        id: song.id,
        title: song.title || "OG B0T track",
        lyrics: null,
        audioUrl: "",
        pending: true,
      };
    }
    if (song.status !== "completed" || !song.audio_path) return null;

    // From the Boss's Drive when the song is kept there (song-audio.server.ts).
    const { fullSongUrl } = await import("@/lib/song-audio.server");
    const audioUrl = await fullSongUrl(supabaseAdmin, song, 60 * 60);
    if (!audioUrl) return null;

    return {
      id: song.id,
      title: song.title || "OG B0T track",
      lyrics: song.lyrics,
      audioUrl,
      coverUrl: /^https:\/\//.test(song.cover_url ?? "") ? song.cover_url : null,
    };
  });

export type PublicCommunityTrack = {
  id: string;
  title: string;
  style: string | null;
  coverUrl: string | null;
  audioUrl: string;
};

/** Public landing playlist: completed, public, revealed tracks only, short-lived signed URLs. */
export const listPublicCommunityTracks = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicCommunityTrack[]> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: songs } = await supabaseAdmin
      .from("songs")
      .select("id,title,style,cover_url,audio_path,drive_audio_id,lyrics,foul_mouth")
      .eq("status", "completed")
      .eq("is_public", true)
      .neq("revealed", false)
      .not("audio_path", "is", null)
      .order("completed_at", { ascending: false })
      .limit(60);
    // One card per song (each prompt makes two versions with the same title), and a short style label.
    const { oncePerTitle, shortStyle } = await import("@/lib/track-style");
    const rows = oncePerTitle(
      // Anyone can open the welcome page, whatever their age: no 18+ songs there.
      (songs ?? [])
        .filter((s) => s.audio_path && !isExplicitSong(s))
        .map((s) => ({ ...s, title: s.title || "OG B0T track" })),
    );
    if (rows.length === 0) return [];
    const { fullSongUrls } = await import("@/lib/song-audio.server");
    const urlBy = await fullSongUrls(supabaseAdmin, rows, 60 * 60);
    return rows
      .map((r) => ({
        id: r.id,
        title: r.title || "OG B0T track",
        style: shortStyle(r.style),
        coverUrl: r.cover_url,
        audioUrl: urlBy.get(r.id) ?? "",
      }))
      .filter((r) => r.audioUrl);
  },
);
