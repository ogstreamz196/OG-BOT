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
      .extend({
        said: z.object({
          video: z.boolean(),
          adult: z.boolean(),
          words: z.boolean(),
          people: z.boolean(),
          youtube: z.boolean(),
          version: z.string().max(20),
        }),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { orderVideo } = await import("./insult-video.server");
    await orderVideo(supabaseAdmin, context.userId, data.songId, data.said);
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

/** Say yes or no to YouTube, any time after ordering. */
export const setVideoYoutube = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => songInput.extend({ on: z.boolean(), version: z.string().max(20) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { setYoutube } = await import("./insult-video.server");
    await setYoutube(supabaseAdmin, context.userId, data.songId, data.on, data.version);
    return { ok: true };
  });

export const loadVideoDesk = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { videoDesk } = await import("./insult-video.server");
    return videoDesk(supabaseAdmin, context.userId);
  });

const id = z.string().max(80);
export const answerVideoOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) =>
    z
      .object({
        id,
        answer: z.union([z.enum(["approved", "no"]), z.object({ link: z.string().max(300) })]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { answerOffer } = await import("./insult-video.server");
    await answerOffer(supabaseAdmin, context.userId, data.id, data.answer);
    return { ok: true };
  });

export const videoIsDown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ id }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { takedownDone } = await import("./insult-video.server");
    await takedownDone(supabaseAdmin, context.userId, data.id);
    return { ok: true };
  });
