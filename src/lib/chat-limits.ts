// How fast one member may use the chats that cost AI time. Kept in the server's own memory, so it adds no database
// work; a server that restarts simply starts counting again. The Boss has no limits.
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const CHAT_LIMITS = {
  /** Ask OG B0T, which can use the paid AI. */
  ask: { minute: 15, day: 400 },
  /** 0G F0RUM lines. */
  forum: { minute: 12, day: 500 },
  /** Battle Zone lines: each one is three free AI calls. */
  zone: { minute: 8, day: 200 },
  /** Voice notes turned into text (paid AI). */
  voice: { minute: 6, day: 100 },
} as const;

export type ChatKind = keyof typeof CHAT_LIMITS;

const seen = new Map<string, number[]>();

/** Counts one use, or says no without counting it. */
export function allowChat(kind: ChatKind, userId: string, now = Date.now()): boolean {
  const key = `${kind}:${userId}`;
  const times = (seen.get(key) ?? []).filter((t) => t > now - DAY);
  const { minute, day } = CHAT_LIMITS[kind];
  const ok = times.length < day && times.filter((t) => t > now - MINUTE).length < minute;
  if (ok) times.push(now);
  // Newest at the end, so the oldest member drops out first when it's full.
  seen.delete(key);
  seen.set(key, times);
  if (seen.size > 5000) seen.delete(seen.keys().next().value!);
  return ok;
}

export const TOO_FAST = "Too many messages. Give it a minute and try again.";
