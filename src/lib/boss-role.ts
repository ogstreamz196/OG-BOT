// Whether an account is the Boss's. His account has the admin role; no account has "boss" (checked
// 2026-12-09: user_roles holds admin, vip, og_bot, user), so checking "boss" alone shut him out. Either
// role counts, like the Boss pages that check both. Never throws.
type RpcClient = {
  rpc: (
    fn: "has_role",
    args: { _user_id: string; _role: string },
  ) => PromiseLike<{ data: unknown }>;
};

export async function isBossUser(
  client: unknown,
  userId: string | null | undefined,
): Promise<boolean> {
  if (!userId) return false;
  try {
    const c = client as RpcClient;
    const [admin, boss] = await Promise.all([
      c.rpc("has_role", { _user_id: userId, _role: "admin" }),
      c.rpc("has_role", { _user_id: userId, _role: "boss" }),
    ]);
    return admin.data === true || boss.data === true;
  } catch {
    return false;
  }
}
