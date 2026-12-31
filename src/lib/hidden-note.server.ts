// Who gets the Hidden note, and the private chat's one (hidden-note.ts says what's in it). Server only.
import type { ChatReply, OgChatInput } from "@/lib/og-chat-input";
import { hiddenNote } from "@/lib/hidden-note";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];

/** The Boss (admin or Boss role), for OG B0T's Hidden notes. Can't tell? Then no. */
export async function isTheBoss(admin: Admin, userId: string): Promise<boolean> {
  const { data, error } = await admin.from("user_roles").select("role").eq("user_id", userId);
  return !error && (data ?? []).some((r) => ["admin", "boss"].includes(r.role as string));
}

/** What the screen is told about a failed private reply. */
export class ChatFailed extends Error {
  constructor(
    message: string,
    readonly hidden: string | null,
  ) {
    super(message);
  }
}

/** One Ask OG B0T turn, with a Hidden note for the Boss when it was slow, empty or failed. */
export async function runOgChatNoted(
  data: OgChatInput,
  context: { userId: string },
  onDelta?: (delta: string) => void,
): Promise<ChatReply> {
  const { runOgChat } = await import("@/lib/og-chat.server");
  const trace: string[] = [];
  const started = Date.now();
  // A long answer isn't a slow one: what counts is the wait for the first words.
  let firstWords = 0;
  const noteFor = async (said: "ai" | "none", problems: string[]) => {
    const ms = (firstWords || Date.now()) - started;
    const note = hiddenNote({ said, ms, trace, problems });
    if (!note) return null;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      return (await isTheBoss(supabaseAdmin, context.userId)) ? note : null;
    } catch {
      return null;
    }
  };
  let reply: ChatReply;
  try {
    reply = await runOgChat(
      data,
      context,
      onDelta &&
        ((d) => {
          firstWords ||= Date.now();
          onDelta(d);
        }),
      trace,
    );
  } catch (e) {
    const message = (e as Error).message || "OG B0T couldn't respond";
    throw new ChatFailed(message, await noteFor("none", [message]));
  }
  const empty = !reply.reply.trim() || reply.reply.trim() === "…";
  const hidden = await noteFor(empty ? "none" : "ai", empty ? ["The answer came back empty."] : []);
  return hidden ? { ...reply, hidden } : reply;
}
