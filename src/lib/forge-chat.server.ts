// OG B0T in the Boss's OG Messenger (OFFLINE FORGE): the same bot, the same voice and the same memory as on this site
// (the Boss, 2026-12-28: "use existing bot so i can modify og bot messenger who then updates on the website for everyone
// else too"). Only the owner's own Forge sign-in gets in. Beast Mode stays in the Forge.
import { forgeHeaders, forgeOwner } from "./forge-songs.server";
import { OWNERS } from "./owners.server";
import { parseOgChatInput, type ChatReply, type OgChatInput } from "./og-chat-input";
import { readLocalSwitch, saveLocalSwitch } from "./local-switch.server";
import { forgetCached } from "./server-cache";

/** His script, his voice and his words: what the Boss can change, here or under Boss, OG Persona. */
const VOICE = ["script", "voice", "dictionary"] as const;
type Voice = Record<(typeof VOICE)[number], string>;
const key = (v: string) => `og_persona.${v}`;

async function owner(admin: any): Promise<string> {
  const { data, error } = await admin.from("profiles").select("id, email").in("email", OWNERS);
  const rows = (data ?? []) as { id: string; email: string }[];
  const me = OWNERS.flatMap((e) => rows.find((r) => r.email.toLowerCase() === e) ?? [])[0];
  if (error || !me) throw new Error(error?.message ?? "no owner account");
  return me.id;
}

async function readVoice(admin: any): Promise<Voice> {
  const { data, error } = await admin
    .from("site_content")
    .select("key, value")
    .in("key", VOICE.map(key));
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { key: string; value: string }[];
  const { PERSONA_DEFAULTS } = await import("./og-persona.server");
  return Object.fromEntries(
    VOICE.map((v) => [v, rows.find((r) => r.key === key(v))?.value || PERSONA_DEFAULTS[v]]),
  ) as Voice;
}

type Talk = (d: OgChatInput, c: { userId: string }) => Promise<ChatReply>;
const talkFor: Talk = async (d, c) => (await import("./og-chat.server")).runOgChat(d, c);

export async function answerForgeChat(
  request: Request,
  getAdmin: () => Promise<any>,
  get = fetch,
  talk: Talk = talkFor,
): Promise<Response> {
  const headers = forgeHeaders(request);
  const say = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers });
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const ok = await forgeOwner(token, get);
  if (ok === "down") return say({ error: "Couldn't check your sign-in. Try again." }, 502);
  if (!ok) return say({ error: "Sign in to the Forge with your OGSTREAMZ account." }, 401);
  try {
    const admin = await getAdmin();
    if (request.method === "GET")
      return say({ voice: await readVoice(admin), localAi: await readLocalSwitch(admin) });
    const ask = (await request.json().catch(() => ({}))) as {
      messages?: OgChatInput["messages"];
      foul?: boolean;
      voice?: Partial<Voice>;
      localAi?: boolean;
    };
    const me = await owner(admin);
    if (typeof ask.localAi === "boolean") {
      await saveLocalSwitch(admin, ask.localAi, me);
      return say({ localAi: await readLocalSwitch(admin) });
    }
    if (ask.voice) {
      const rows = VOICE.flatMap((v) => {
        const value = ask.voice?.[v];
        return typeof value === "string" ? [{ key: key(v), value, updated_by: me }] : [];
      });
      if (!rows.length || rows.some((r) => r.value.length > 5000))
        return say({ error: "Each part can be 5,000 letters at most." }, 400);
      const at = new Date().toISOString();
      const { error } = await admin.from("site_content").upsert(
        rows.map((r) => ({ ...r, updated_at: at })),
        { onConflict: "key" },
      );
      if (error) throw new Error(error.message);
      forgetCached("og-persona-content");
      return say({ voice: await readVoice(admin) });
    }
    if (!Array.isArray(ask.messages) || !ask.messages.length)
      return say({ error: "Nothing was said." }, 400);
    const input = parseOgChatInput({
      messages: ask.messages,
      mode: "og",
      pageContext: "OG Messenger",
    });
    const { reply } = await talk(
      { ...input, forge: true, forgeFoul: ask.foul !== false },
      { userId: me },
    );
    return say({ reply });
  } catch (e) {
    console.error("[forge-chat]", e instanceof Error ? e.message : e);
    return say({ error: "OG B0T couldn't answer. Try again." }, 500);
  }
}
