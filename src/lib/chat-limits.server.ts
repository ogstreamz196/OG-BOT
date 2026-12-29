import { allowChat, TOO_FAST, type ChatKind } from "./chat-limits";
import { cached } from "./server-cache";

/** Stops a member going too fast. Never the Boss, whose roles are only looked up once someone hits a limit. */
export async function limitChat(admin: any, kind: ChatKind, userId: string): Promise<void> {
  if (allowChat(kind, userId)) return;
  const boss = await cached(`no-limits:${userId}`, 60_000, async () => {
    const { data, error } = await admin.from("user_roles").select("role").eq("user_id", userId);
    if (error) throw new Error(error.message);
    return ((data ?? []) as { role: string }[]).some(
      (r) => r.role === "boss" || r.role === "admin",
    );
  }).catch(() => false);
  if (!boss) throw new Error(TOO_FAST);
}
