import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Sends one of the Boss's own tracks to his Forge as a full-length film (forge-film.ts). */
export const sendForgeFilm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d) => z.object({ songId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ordersFolder, sendFilm } = await import("./forge-film.server");
    return sendFilm(supabaseAdmin, context.userId, data.songId, await ordersFolder());
  });

export const myForgeFilms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { myFilms, ordersFolder } = await import("./forge-film.server");
    return myFilms(supabaseAdmin, context.userId, await ordersFolder());
  });
