import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Pictures OG B0T said he'd never make, now finished. */
export const myOgPictures = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { finishedPictures } = await import("./og-picture.server");
    return { pictures: await finishedPictures(supabaseAdmin, context.userId) };
  });

export const ogPictureUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { pictureUrl } = await import("./og-picture.server");
    return { url: await pictureUrl(supabaseAdmin, context.userId, data.id) };
  });
