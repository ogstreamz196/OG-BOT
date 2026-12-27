import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const songInput = z.object({ songId: z.string().uuid() });

export const myInsultVideo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => songInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { viewJob } = await import("./insult-video.server");
    return viewJob(supabaseAdmin, context.userId, data.songId);
  });

export const orderInsultVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    songInput
      .extend({ look: z.enum(["cartoon", "clay", "comic"]), agreed: z.literal(true) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { orderVideo } = await import("./insult-video.server");
    await orderVideo(supabaseAdmin, context.userId, data.songId, data.look);
    return { ok: true };
  });

export const cancelInsultVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => songInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { cancelVideo } = await import("./insult-video.server");
    await cancelVideo(supabaseAdmin, context.userId, data.songId);
    return { ok: true };
  });
