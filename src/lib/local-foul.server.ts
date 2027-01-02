// Foul Mouth from the Boss's own Intel (the Boss, 2026-12-26: "wire up a model on my intel to take over ogbot foul
// mouth everywhere … let intel take over when online", "no usage restriction because its on my local storage").
// Members get it while the Boss's switch is on (local-switch.server.ts, in the Boss's messenger).
// The model runs in Ollama on that PC. It costs nothing, so nothing here is capped or charged. When it's off, busy,
// slow or gives a bad answer, the online models answer as before. Off unless OG_LOCAL_AI_URL is set (site.env).
// Since 2027-01-02 (the Boss: "Build steps 1 to 3"): the model is kept in memory (warmLocalFoul, from the site's 5-minute
// job), it gets a handful of the master script, and the Pocket's graphics card answers instead while it's free.
import {
  clampFoulLevel,
  endCleanly,
  localFoulPrompt,
  localReplyOk,
  type FoulWords,
} from "./foul-level";
import {
  ACCENTS,
  ENGLISH,
  FLAVOURS,
  LINES,
  OFF_LIMITS,
  languageBlock,
  pick,
} from "./foul-master.server";
import { GPU_PORT, parseForgeCards } from "./local-ai";
import { isSerious } from "./og-heat";

/**
 * headMs: how long the Intel has a chat reply to itself (15 s until 2026-12-31: the Boss, "its gones mega slow"). Cuss battles
 * give it no head start at all (fetchAiChat). maxMs: when it's given up on. cardMs: the same for the graphics card, which
 * answers in about a second or is busy with something the Forge's card file doesn't know about (a song being written by the
 * job queue, 2027-01-02); it's then left alone for cardRestMs.
 */
export const localFoulTiming = {
  headMs: 4_000,
  maxMs: 45_000,
  checkMs: 30_000,
  wordsMs: 30 * 60_000,
  cardMs: 6_000,
  cardRestMs: 3 * 60_000,
};

type Msg = { role?: string; content?: unknown };
type Seat = {
  /** "local": the Intel's own small model. "card": a bigger one on the Pocket's graphics card. */
  who: "local" | "card";
  base: string;
  model: string;
  headers: Record<string, string>;
  /** How long the model stays in memory after this answer. */
  keep: string;
  /** How much it can hold. Asking a loaded model for another size makes it load again, under whoever is using it. */
  ctx?: number;
};

function config(): Seat | null {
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
    who: "local",
    base: url.href.replace(/\/+$/, ""),
    model: process.env.OG_LOCAL_AI_MODEL?.trim() || "llama3.2:3b",
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    keep: "30m",
    ctx: 4096,
  };
}

let checked = { at: 0, id: "", ok: false };
let mine = { at: 0, swears: "" };
const busy = { local: false, card: false };
let cardRestsUntil = 0;

/** For tests. */
export function resetLocalFoul(): void {
  checked = { at: 0, id: "", ok: false };
  mine = { at: 0, swears: "" };
  busy.local = busy.card = false;
  cardRestsUntil = 0;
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

/* ── The Pocket's graphics card ── */

/**
 * The card's savage models, best first. Four were tried on the real prompt (2027-01-02): the first stuck closest to what was
 * said and swore in every line. It's also the one the Forge itself chats with.
 */
export const CARD_MODELS = ["gemma4:12b", "dolphin3:8b"];

/** What the OFFLINE FORGE on this PC last wrote about the cards it knows; the signal engine reads the same file. */
export const cardFile = {
  read: async (): Promise<string | null> => {
    try {
      const { readFile } = await import("node:fs/promises");
      const root = process.env.ProgramData || "C:\\ProgramData";
      return await readFile(`${root}\\OG-BOT\\gpu.json`, "utf8");
    } catch {
      return null; // no Forge here
    }
  },
};

/**
 * The card, when it can answer this second: the Forge says it's free, and a savage model is loaded already. The site never
 * loads one itself: queued films and songs use the card without the Forge's file knowing, and 9 GB arriving in the middle
 * would spoil them (seen 2027-01-02). It leaves how long the model stays, and its size, as they were. Never throws.
 */
async function cardSeat(): Promise<Seat | null> {
  if (busy.card || Date.now() < cardRestsUntil) return null;
  try {
    const card = parseForgeCards(await cardFile.read()).find((c) => c.free);
    if (!card) return null;
    const base = `http://${card.ip}:${GPU_PORT}`;
    const r = await fetch(`${base}/api/ps`, { signal: AbortSignal.timeout(800) });
    if (!r.ok) return null;
    type Loaded = { name?: string; context_length?: number; expires_at?: string };
    const loaded = ((await r.json()) as { models?: Loaded[] }).models ?? [];
    const ready = CARD_MODELS.map((m) => loaded.find((l) => l.name === m)).find(Boolean);
    if (!ready?.name) return null;
    const left = Math.round((Date.parse(ready.expires_at ?? "") - Date.now()) / 1000);
    return {
      who: "card",
      base,
      model: ready.name,
      headers: { "Content-Type": "application/json" },
      keep: `${Number.isFinite(left) ? Math.max(60, left) : 600}s`,
      ctx: ready.context_length,
    };
  } catch {
    return null; // off or asleep
  }
}

/* ── What it's told ── */

/** A handful of the master script for the card: a bigger model makes something of the accents, voices and pictures. */
export function localAmmo(rand: () => number = Math.random): string {
  const e = ENGLISH;
  const accent = pick(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[], 1, rand)[0];
  return [
    "FRESH AMMO (use two or three, never all of it):",
    `Names: ${pick(e.names, 8, rand).join(", ")}`,
    `In front: ${pick(e.adjectives, 6, rand).join(", ")}`,
    `Pictures (one at most): ${pick(e.pictures, 3, rand).join("; ")}`,
    `A dash of ${accent}: ${pick(ACCENTS[accent], 4, rand).join(", ")}`,
    `Voice: ${pick(FLAVOURS, 1, rand)[0].how}`,
    `How good a line has to be (never copy): ${pick(LINES.cusses, 2, rand).join(" / ")}`,
  ].join("\n");
}

/** Fresh swears in place of the prompt's usual nine. */
export function localSwears(rand: () => number = Math.random): string {
  const e = ENGLISH;
  return [
    "fuck",
    "fucking",
    ...pick(e.core.slice(6), 3, rand),
    ...pick(e.compounds, 4, rand),
    ...pick(e.names, 4, rand),
  ].join(", ");
}

/**
 * The Intel's small model only gets the swears: given the accents, voices and pictures too, it wrote longer and softer
 * lines (tried on the PC, 2027-01-02). It keeps the same ones for half an hour: reading new ones takes it seconds, so the
 * 5-minute job does that.
 */
function intelWords(): FoulWords {
  if (!mine.swears || Date.now() - mine.at > localFoulTiming.wordsMs)
    mine = { at: Date.now(), swears: localSwears() };
  return { swears: mine.swears };
}

/** The language the site asked for (og-persona.server.ts), or null for English. Pure. */
export function askedLanguage(body: Record<string, unknown>): string | null {
  const first = (Array.isArray(body.messages) ? (body.messages as Msg[]) : [])[0];
  const text = first?.role === "system" && typeof first.content === "string" ? first.content : "";
  return /OUTPUT LANGUAGE: Reply ENTIRELY in ([^.\n]{2,40})\./.exec(text)?.[1]?.trim() ?? null;
}

/** The chat cut down to what a small model reads quickly. Null when this isn't one for it. Pure. */
export function localFoulMessages(
  body: Record<string, unknown>,
  level: number,
  words: FoulWords = {},
): { role: string; content: string }[] | null {
  const all = Array.isArray(body.messages) ? (body.messages as Msg[]) : [];
  const chat = all.filter((m) => m.role === "user" || m.role === "assistant");
  const last = chat.at(-1);
  // Pictures and anything serious go to the bigger online models.
  if (last?.role !== "user" || chat.some((m) => typeof m.content !== "string")) return null;
  if (chat.slice(-6).some((m) => m.role === "user" && isSerious(m.content as string))) return null;
  return [
    { role: "system", content: localFoulPrompt(clampFoulLevel(level), words) },
    ...chat
      .slice(-4)
      .map((m) => ({ role: m.role as string, content: (m.content as string).slice(-500) })),
  ];
}

/* ── Asking ── */

/** One answer from Ollama's own chat address: unlike its /v1 one, it takes how long to stay in memory. */
async function ask(
  s: Seat,
  messages: { role: string; content: string }[],
  words: number,
  signal: AbortSignal,
): Promise<string | null> {
  const res = await fetch(`${s.base}/api/chat`, {
    method: "POST",
    headers: s.headers,
    body: JSON.stringify({
      model: s.model,
      messages,
      stream: false,
      keep_alive: s.keep,
      ...(s.model.startsWith("gemma4") ? { think: false } : {}),
      options: { temperature: 1, num_predict: words, ...(s.ctx ? { num_ctx: s.ctx } : {}) },
    }),
    signal,
  });
  if (!res.ok) return null;
  const j = (await res.json()) as { message?: { content?: string }; done_reason?: string };
  const said = (j.message?.content ?? "").trim();
  return j.done_reason === "length" ? endCleanly(said) : said;
}

/**
 * Keeps the Intel's model in memory with its words already read, so the first cuss of the day isn't a 27-second wait. Run
 * by the site's 5-minute job. Anyone who writes in the meantime is answered online. Never throws.
 */
export async function warmLocalFoul(): Promise<"off" | "busy" | "awake" | "no answer"> {
  const c = config();
  if (!c || !(await localFoulOnline())) return "off";
  if (busy.local) return "busy";
  busy.local = true;
  try {
    const messages = [
      { role: "system", content: localFoulPrompt(1, intelWords()) },
      { role: "user", content: "alright" },
    ];
    return (await ask(c, messages, 1, AbortSignal.timeout(120_000))) === null
      ? "no answer"
      : "awake";
  } catch {
    return "no answer";
  } finally {
    busy.local = false;
  }
}

export type LocalFoulRun = { reply: Promise<string | null>; abort: () => void; who: Seat["who"] };

/** Starts a reply on the card or the Intel, or null when neither can take it now. Never throws. */
export async function startLocalFoul(
  body: Record<string, unknown>,
  level: number,
): Promise<LocalFoulRun | null> {
  const c = config();
  if (!c || !localFoulMessages(body, level)) return null;
  const language = askedLanguage(body);
  let seat = await cardSeat();
  // The Intel's own small model only swears properly in English.
  if (!seat && !language && !busy.local && (await localFoulOnline())) seat = c;
  if (!seat || busy[seat.who]) return null;
  const { who } = seat;
  const words: FoulWords =
    who === "local"
      ? intelWords()
      : language
        ? {
            ammo: `Reply ENTIRELY in ${language}, in Latin letters, like a native. ${languageBlock(language, 12)}`,
          }
        : { swears: localSwears(), ammo: localAmmo() };
  const messages = localFoulMessages(body, level, words)!;
  busy[who] = true;
  const ctrl = new AbortController();
  const began = Date.now();
  const timer = setTimeout(
    () => {
      if (who === "card") cardRestsUntil = Date.now() + localFoulTiming.cardRestMs;
      ctrl.abort();
    },
    who === "card" ? localFoulTiming.cardMs : localFoulTiming.maxMs,
  );
  const reply = (async () => {
    try {
      const text = await ask(seat, messages, 60, ctrl.signal);
      return text && localReplyOk(text) && !OFF_LIMITS.test(text) ? text : null;
    } catch {
      if (!ctrl.signal.aborted && who === "local")
        checked = { ...checked, at: Date.now(), ok: false };
      // Off, or the chat gave up waiting. Dropped within its head start, it just wasn't needed.
      if (who === "card" && (!ctrl.signal.aborted || Date.now() - began >= localFoulTiming.headMs))
        cardRestsUntil = Date.now() + localFoulTiming.cardRestMs;
      return null;
    } finally {
      clearTimeout(timer);
      busy[who] = false;
    }
  })();
  return { reply, abort: () => ctrl.abort(), who };
}
