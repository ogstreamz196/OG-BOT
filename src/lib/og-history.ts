/**
 * Past Ask OG B0T chats, in a menu like other chat apps (the Boss, 2026-12-28). Kept on this device only, per account; the open
 * chat stays in OgChat's own saved thread and is copied here as it goes.
 */
import type { OgChatMessage } from "@/lib/og-chat-input";

export type PastChat = { id: string; title: string; at: number; messages: OgChatMessage[] };
const KEEP = 50;
const key = (uid: string) => `og-ask-history-v1:${uid}`;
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
  const chat = { id, title: old?.title ?? titleOf(messages), at: now, messages };
  write(uid, [chat, ...list.filter((c) => c.id !== id)]);
}
export const forgetChat = (uid: string, id: string) =>
  write(
    uid,
    readHistory(uid).filter((c) => c.id !== id),
  );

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
