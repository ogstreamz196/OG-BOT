/**
 * Past Ask OG B0T chats, saved to the member's account so they follow them to any device (the Boss, 2026-12-28). The device's own
 * list (og-history.ts) still works with no internet; this brings the two together. The table is `og_threads`: each member can only
 * reach their own rows, and the server keeps the newest 100.
 */
import { forgottenChats, markSent, mergeChats, unsentChats, type PastChat } from "@/lib/og-history";

type Row = { id: string; title: string; messages: PastChat["messages"]; updated_at: string };
type Answer<T> = PromiseLike<{ data: T | null; error: unknown }>;
/** The three things this needs from the database, so a test can stand in for it. */
export type ThreadStore = {
  newest(): Answer<Row[]>;
  save(chat: Pick<Row, "id" | "title" | "messages">): Answer<{ updated_at: string }>;
  remove(ids: string[]): Answer<unknown>;
};
export const ASKED = 50;

const running = new Map<string, Promise<boolean>>();
/** Sends what's new here, takes what's new there. True when both sides agree. Never throws: offline just means later. */
export function syncChats(uid: string, store: ThreadStore): Promise<boolean> {
  const already = running.get(uid);
  if (already) return already;
  const job = run(uid, store)
    .catch(() => false)
    .finally(() => running.delete(uid));
  running.set(uid, job);
  return job;
}
async function run(uid: string, store: ThreadStore): Promise<boolean> {
  const gone = forgottenChats(uid);
  if (gone.length) {
    const { error } = await store.remove(gone);
    if (error) return false;
  }
  const { data, error } = await store.newest();
  if (error || !data) return false;
  mergeChats(uid, data, gone, data.length >= ASKED);
  let all = true;
  for (const chat of unsentChats(uid)) {
    const { data: saved, error: failed } = await store.save({
      id: chat.id,
      title: chat.title,
      messages: chat.messages,
    });
    if (failed || !saved) all = false;
    else markSent(uid, chat, saved.updated_at);
  }
  return all;
}
