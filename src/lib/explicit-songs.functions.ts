import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isExplicitSong } from "./explicit-songs";

/** Which of these community songs are 18+, so the under-18 version can leave them out. Only ids come back. */
export const explicitSongIds = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { ids: string[] }) =>
    z.object({ ids: z.array(z.string().uuid()).max(100) }).parse(d),
  )
  .handler(async ({ data }) => {
    if (!data.ids.length) return { ids: [] as string[] };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("songs")
      .select("id, title, lyrics, foul_mouth")
      .in("id", data.ids);
    if (error) throw new Error("Couldn't load the songs. Try again.");
    return { ids: (rows ?? []).filter(isExplicitSong).map((r) => r.id) };
  });
