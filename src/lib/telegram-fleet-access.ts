type Context = {
  userId: string;
  supabase: {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: "admin" },
    ) => PromiseLike<{ data: unknown; error: unknown }>;
  };
};

const isBoss = async (context: Context) => {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  return !error && data === true;
};

/** The Boss only: who else may run the bots, and nothing less. */
export async function requireBossOnly(context: Context) {
  if (!(await isBoss(context))) throw new Error("Forbidden");
}

/** The Boss, or someone whose linked Telegram account number is on the bot admins list. */
export async function requireFleetBoss(context: Context) {
  if (await isBoss(context)) return;
  let ok = false;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isBotAdmin } = await import("./bot-admins.server");
    ok = await isBotAdmin(supabaseAdmin, context.userId);
  } catch {
    /* any doubt is a no */
  }
  if (!ok) throw new Error("Forbidden");
}
