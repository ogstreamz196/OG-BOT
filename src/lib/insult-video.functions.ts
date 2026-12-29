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

/** Offer a finished video for the community section of our channel, or take the offer back. */
export const offerInsultVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => songInput.extend({ on: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { offerVideo } = await import("./insult-video.server");
    await offerVideo(supabaseAdmin, context.userId, data.songId, data.on);
    return { ok: true };
  });

export const listVideoOffers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { videoOffers } = await import("./insult-video.server");
    return videoOffers(supabaseAdmin, context.userId);
  });

export const answerVideoOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ id: z.string().max(80), share: z.enum(["posted", "no"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { answerOffer } = await import("./insult-video.server");
    await answerOffer(supabaseAdmin, context.userId, data.id, data.share);
    return { ok: true };
  });
