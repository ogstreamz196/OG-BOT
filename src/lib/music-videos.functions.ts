import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const idInput = z.object({ id: z.string().uuid() });

export const listMusicVideos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { viewVideos } = await import("./music-videos.server");
    return viewVideos(supabaseAdmin, context.userId);
  });

export const startMusicVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { startUpload } = await import("./music-videos.server");
    return startUpload(supabaseAdmin, context.userId);
  });

export const addMusicVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => idInput.extend({ title: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { addVideo } = await import("./music-videos.server");
    await addVideo(supabaseAdmin, context.userId, data.id, data.title);
    return { ok: true };
  });

export const removeMusicVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => idInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { removeVideo } = await import("./music-videos.server");
    await removeVideo(supabaseAdmin, context.userId, data.id);
    return { ok: true };
  });
