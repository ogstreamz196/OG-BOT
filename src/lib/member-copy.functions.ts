import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// A signed-in member's own copy trading (the /copy page). Only ever their own row; the MetaApi key is
// never sent back.

export const getMyCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ fresh: z.boolean().optional() }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { memberCopyView } = await import("./member-copy.server");
    return memberCopyView(supabaseAdmin, context.userId, !!data.fresh);
  });

export const connectMyCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        token: z.string().max(4000),
        login: z.string().max(20),
        password: z.string().max(80),
        server: z.string().max(80),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { connectMemberCopy } = await import("./member-copy.server");
    return connectMemberCopy(supabaseAdmin, context.userId, data);
  });

export const setMyCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        on: z.boolean().optional(),
        risk: z.union([z.literal(25), z.literal(50)]).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { setMemberCopy } = await import("./member-copy.server");
    return setMemberCopy(supabaseAdmin, context.userId, data);
  });

export const disconnectMyCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { disconnectMemberCopy } = await import("./member-copy.server");
    return { ok: await disconnectMemberCopy(supabaseAdmin, context.userId) };
  });
