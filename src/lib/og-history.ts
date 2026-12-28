/**
 * Past Ask OG B0T chats, in a menu like other chat apps (the Boss, 2026-12-28). This is the device's own list, per account; the open
 * chat stays in OgChat's own saved thread and is copied here as it goes. og-history-sync.ts saves the list to the account.
 */
import type { OgChatMessage } from "@/lib/og-chat-input";

export type PastChat = {
  id: string;
  title: string;
  at: number;
  messages: OgChatMessage[];
  sent?: number;
  up?: string;
};
// `sent`: the `at` that the account has. `up`: the account's own time for that copy.
const KEEP = 50;
const key = (uid: string) => `og-ask-history-v1:${uid}`;
const goneKey = (uid: string) => `og-ask-gone-v1:${uid}`;
const openKey = (uid: string) => `og-ask-open-v1:${uid}`;

export function readHistory(uid: string): PastChat[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(key(uid)) ?? "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (c): c is PastChat =>
          !!c &&
          typeof c.id === "string" &&
          typeof c.title === "string" &&
          Number.isFinite(c.at) &&
          Array.isArray(c.messages),
      )
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
}
/** Saves the list; when the browser's space runs out, the oldest chats make room. */
function write(uid: string, list: PastChat[]): boolean {
  for (let keep = Math.min(list.length, KEEP); keep >= 0; keep = keep > 1 ? keep >> 1 : keep - 1) {
    try {
      window.localStorage.setItem(key(uid), JSON.stringify(list.slice(0, keep)));
      return keep > 0 || list.length === 0;
    } catch {
      // full: try with fewer
    }
  }
  return false;
}
/** The first thing they asked, short enough for one line. */
export function titleOf(messages: OgChatMessage[]): string {
  const said =
    messages
      .find((m) => m.role === "user")
      ?.content.replace(/\s+/g, " ")
      .trim() ?? "";
  const letters = [...said];
  return letters.length > 60 ? `${letters.slice(0, 57).join("").trimEnd()}…` : said || "New chat";
}
/** Keeps a chat once something was asked in it. The same words again change nothing, not even its date. */
export function keepChat(uid: string, id: string, messages: OgChatMessage[], now = Date.now()) {
  if (!messages.some((m) => m.role === "user")) return;
  const list = readHistory(uid);
  const old = list.find((c) => c.id === id);
  if (old && JSON.stringify(old.messages) === JSON.stringify(messages)) return;
  const chat = { ...old, id, title: old?.title ?? titleOf(messages), at: now, messages };
  write(uid, [chat, ...list.filter((c) => c.id !== id)]);
}
/** Deleted here now, and from the account at the next sync (remembered in case there's no internet). */
export function forgetChat(uid: string, id: string) {
  write(
    uid,
    readHistory(uid).filter((c) => c.id !== id),
  );
  try {
    const gone = [id, ...forgottenChats(uid).filter((g) => g !== id)].slice(0, 200);
    window.localStorage.setItem(goneKey(uid), JSON.stringify(gone));
  } catch {
    // private window
  }
}
export function forgottenChats(uid: string): string[] {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(goneKey(uid)) ?? "[]");
    return Array.isArray(v) ? v.filter((g): g is string => typeof g === "string") : [];
  } catch {
    return [];
  }
}

type Kept = { id: string; title: string; messages: OgChatMessage[]; updated_at: string };
export const unsentChats = (uid: string) => readHistory(uid).filter((c) => c.sent !== c.at);
export function markSent(uid: string, chat: PastChat, up: string) {
  // Words added while it was being sent keep the chat unsent.
  write(
    uid,
    readHistory(uid).map((c) => (c.id === chat.id ? { ...c, sent: chat.at, up } : c)),
  );
}
/** Brings in what the account has. Unsent words here win; a chat deleted on another device goes here too. `more`: the account has
 *  older chats than these. `cleared`: deletions the account has now been told about. */
export function mergeChats(uid: string, rows: Kept[], cleared: string[], more: boolean) {
  const gone = forgottenChats(uid);
  const here = readHistory(uid);
  const there = new Map(rows.map((r) => [r.id, r]));
  const oldest = Math.min(...rows.map((r) => Date.parse(r.updated_at)));
  const list = here.flatMap((c) => {
    const row = there.get(c.id);
    there.delete(c.id);
    if (c.sent !== c.at) return [c];
    if (!row) return more && Date.parse(c.up ?? "") < oldest ? [c] : [];
    return row.updated_at === c.up ? [c] : [fromAccount(row)];
  });
  for (const row of there.values())
    if (!gone.includes(row.id) && Array.isArray(row.messages)) list.push(fromAccount(row));
  write(
    uid,
    list.sort((a, b) => b.at - a.at),
  );
  try {
    window.localStorage.setItem(
      goneKey(uid),
      JSON.stringify(gone.filter((g) => !cleared.includes(g))),
    );
  } catch {
    // private window
  }
}
function fromAccount(row: Kept): PastChat {
  const at = Date.parse(row.updated_at);
  return { id: row.id, title: row.title, messages: row.messages, at, sent: at, up: row.updated_at };
}

/** Which chat is open now, the same in every tab. */
export function openChatId(uid: string): string {
  try {
    const have = window.localStorage.getItem(openKey(uid));
    if (have) return have;
  } catch {
    // private window
  }
  return setOpenChat(uid, crypto.randomUUID());
}
export function setOpenChat(uid: string, id: string): string {
  try {
    window.localStorage.setItem(openKey(uid), id);
  } catch {
    // private window: history lasts while it's open
  }
  return id;
}

export function byDay(list: PastChat[], now = Date.now()): { name: string; chats: PastChat[] }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const ago = (days: number) => new Date(start).setDate(start.getDate() - days);
  const groups = [
    { name: "Today", from: ago(0) },
    { name: "Yesterday", from: ago(1) },
    { name: "Last 7 days", from: ago(7) },
    { name: "Older", from: -Infinity },
  ].map((g) => ({ ...g, chats: [] as PastChat[] }));
  for (const c of list) groups.find((g) => c.at >= g.from)!.chats.push(c);
  return groups.filter((g) => g.chats.length).map(({ name, chats }) => ({ name, chats }));
}
