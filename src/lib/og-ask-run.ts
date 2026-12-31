/**
 * The Ask OG B0T answer that's being written, kept outside the page: leaving the chat (for the 0G F0RUM, the store, the
 * past-chats menu) no longer loses it. One at a time per browser tab.
 */
import type { ChatReply, OgChatMessage } from "@/lib/og-chat-input";
import { keepChat, openChatId, readHistory } from "@/lib/og-history";
import { writeStored } from "@/lib/safe-storage";
import { isHoldingMessage } from "@/lib/trade-signal";

export const MAX_PERSISTED = 60;
export const threadKey = (uid: string | null | undefined) =>
  `og-messenger-thread-v3:${uid ?? "anon"}`;

/** The chat that's open on this device. */
export function loadThread(uid: string | null | undefined): OgChatMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(threadKey(uid)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (m): m is OgChatMessage =>
        m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
    );
  } catch {
    return [];
  }
}
export function saveThread(uid: string | null | undefined, messages: OgChatMessage[]) {
  writeStored(threadKey(uid), JSON.stringify(messages.slice(-MAX_PERSISTED)));
}

/** True when the last thing in the chat is their question, with no answer yet. */
export function unanswered(messages: OgChatMessage[]): boolean {
  const last = messages.filter((m) => !isHoldingMessage(m.content)).at(-1);
  return last?.role === "user";
}

export type AskState = {
  uid: string;
  /** Still being answered. */
  busy: boolean;
  /** The words so far. */
  draft: string;
  /** Why the last one failed. Shown under the chat, never saved in it or sent to the AI. */
  error: string | null;
  /** The Boss only: OG B0T's own note on what went wrong. Never saved in the chat either. */
  hidden?: string | null;
};

let state: AskState | null = null;
let ctrl: AbortController | null = null;
const watchers = new Set<() => void>();
const open = new Map<string, (content: string) => void>();

function set(next: AskState | null) {
  state = next;
  watchers.forEach((w) => w());
}
export const askState = () => state;
export function watchAsk(fn: () => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}
export function clearAskError(uid: string) {
  if (state?.uid === uid && !state.busy) set(null);
}

/** The chat on the page takes answers itself; without one they're filed on the device. */
export function onAnswer(uid: string, fn: (content: string) => void): () => void {
  open.set(uid, fn);
  return () => {
    if (open.get(uid) === fn) open.delete(uid);
  };
}

function land(uid: string, chatId: string, content: string) {
  const answer: OgChatMessage = { role: "assistant", content };
  if (openChatId(uid) !== chatId) {
    // Another chat was opened meanwhile (a second tab): the answer goes with its own question.
    const chat = readHistory(uid).find((c) => c.id === chatId);
    if (chat) keepChat(uid, chatId, [...chat.messages, answer].slice(-MAX_PERSISTED));
    return;
  }
  const page = open.get(uid);
  if (page) return page(content);
  const next = [...loadThread(uid), answer].slice(-MAX_PERSISTED);
  saveThread(uid, next);
  keepChat(uid, chatId, next);
}

/** Asks, unless an answer is already on its way. Never throws. */
export async function runAsk(job: {
  uid: string;
  send: (onDelta: (d: string) => void, signal: AbortSignal) => Promise<ChatReply>;
  /** The reply as it's kept in the chat. */
  toContent: (res: ChatReply) => string;
  errorText: (e: unknown) => string;
}): Promise<void> {
  if (state?.busy) return;
  const { uid } = job;
  const chatId = openChatId(uid);
  const mine = new AbortController();
  ctrl = mine;
  set({ uid, busy: true, draft: "", error: null });
  try {
    const res = await job.send((d) => {
      if (ctrl === mine && !mine.signal.aborted)
        set({ uid, busy: true, draft: (state?.draft ?? "") + d, error: null });
    }, mine.signal);
    if (mine.signal.aborted) return;
    set(res.hidden ? { uid, busy: false, draft: "", error: null, hidden: res.hidden } : null);
    land(uid, chatId, job.toContent(res));
  } catch (e) {
    if (mine.signal.aborted) return;
    set({
      uid,
      busy: false,
      draft: "",
      error: job.errorText(e),
      hidden: (e as { hidden?: string })?.hidden,
    });
  } finally {
    if (ctrl === mine) ctrl = null;
  }
}

/** Stop: what he'd already said stays in the chat. */
export function stopAsk() {
  if (!state?.busy || !ctrl) return;
  const { uid, draft } = state;
  ctrl.abort();
  ctrl = null;
  set(null);
  if (draft.trim()) land(uid, openChatId(uid), draft.trim());
  else set({ uid, busy: false, draft: "", error: "Stopped." });
}
