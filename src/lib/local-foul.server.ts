// Foul Mouth from the Boss's own Intel (the Boss, 2026-12-26: "wire up a model on my intel to take over ogbot foul
// mouth everywhere … let intel take over when online", "no usage restriction because its on my local storage").
// Members get it while the Boss's switch is on (local-switch.server.ts, in the Boss's messenger).
// The model runs in Ollama on that PC. It costs nothing, so nothing here is capped or charged. When it's off, busy,
// slow or gives a bad answer, the online models answer as before. Off unless OG_LOCAL_AI_URL is set (site.env).
import { clampFoulLevel, endCleanly, localFoulPrompt, localReplyOk } from "./foul-level";
import { isSerious } from "./og-heat";

/**
 * headMs: how long the Intel has a chat reply to itself (15 s until 2026-12-31: the Boss, "its gones mega slow"). Cuss battles
 * give it no head start at all (fetchAiChat). maxMs: when it's given up on.
 */
export const localFoulTiming = { headMs: 4_000, maxMs: 45_000, checkMs: 30_000 };

type Msg = { role?: string; content?: unknown };

function config(): { base: string; model: string; headers: Record<string, string> } | null {
  const raw = process.env.OG_LOCAL_AI_URL?.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const key = process.env.OG_LOCAL_AI_KEY?.trim();
  // This PC itself, or a locked https address: chats never cross the internet open or unencrypted.
  const here = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!here && !(url.protocol === "https:" && key)) return null;
  return {
    base: url.href.replace(/\/+$/, ""),
    model: process.env.OG_LOCAL_AI_MODEL?.trim() || "llama3.2:3b",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
  };
}

let checked = { at: 0, id: "", ok: false };
let busy = false;

/** For tests. */
export function resetLocalFoul(): void {
  checked = { at: 0, id: "", ok: false };
  busy = false;
}

/** Is the Intel on, with its model there? Asked at most every 30 seconds. Never throws. */
export async function localFoulOnline(): Promise<boolean> {
  const c = config();
  if (!c) return false;
  const id = `${c.base}|${c.model}`;
  if (checked.id === id && Date.now() - checked.at < localFoulTiming.checkMs) return checked.ok;
  let ok = false;
  try {
    const res = await fetch(`${c.base}/v1/models`, {
      headers: c.headers,
      signal: AbortSignal.timeout(1_500),
    });
    const j = res.ok ? ((await res.json()) as { data?: { id?: string }[] }) : {};
    ok = (j.data ?? []).some((m) => m.id === c.model);
  } catch {
    /* off */
  }
  checked = { at: Date.now(), id, ok };
  return ok;
}

/** The chat cut down to what a small model reads quickly. Null when this isn't one for it. Pure. */
export function localFoulMessages(
  body: Record<string, unknown>,
  level: number,
): { role: string; content: string }[] | null {
  const all = Array.isArray(body.messages) ? (body.messages as Msg[]) : [];
  const chat = all.filter((m) => m.role === "user" || m.role === "assistant");
  const last = chat.at(-1);
  // Pictures and anything serious go to the bigger online models.
  if (last?.role !== "user" || chat.some((m) => typeof m.content !== "string")) return null;
  if (chat.slice(-6).some((m) => m.role === "user" && isSerious(m.content as string))) return null;
  return [
    { role: "system", content: localFoulPrompt(clampFoulLevel(level)) },
    ...chat
      .slice(-4)
      .map((m) => ({ role: m.role as string, content: (m.content as string).slice(-500) })),
  ];
}

export type LocalFoulRun = { reply: Promise<string | null>; abort: () => void };

/** Starts a reply on the Intel, or null when it's off or already answering someone. Never throws. */
export async function startLocalFoul(
  body: Record<string, unknown>,
  level: number,
): Promise<LocalFoulRun | null> {
  const c = config();
  const messages = c && localFoulMessages(body, level);
  if (!c || !messages || !(await localFoulOnline()) || busy) return null;
  busy = true;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), localFoulTiming.maxMs);
  const reply = (async () => {
    try {
      const res = await fetch(`${c.base}/v1/chat/completions`, {
        method: "POST",
        headers: c.headers,
        body: JSON.stringify({ model: c.model, messages, temperature: 1, max_tokens: 60 }),
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      const j = (await res.json()) as {
        choices?: { message?: { content?: string }; finish_reason?: string }[];
      };
      const said = (j.choices?.[0]?.message?.content ?? "").trim();
      const text = j.choices?.[0]?.finish_reason === "length" ? endCleanly(said) : said;
      return localReplyOk(text) ? text : null;
    } catch {
      if (!ctrl.signal.aborted) checked = { ...checked, at: Date.now(), ok: false };
      return null;
    } finally {
      clearTimeout(timer);
      busy = false;
    }
  })();
  return { reply, abort: () => ctrl.abort() };
}
