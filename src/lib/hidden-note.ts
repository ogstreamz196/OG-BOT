// The Hidden note (the Boss, 2026-12-31: "make ogbot talk back to me privatly in the same chat so only i can see it.. tag it as
// hidden and let it diagnose its problems"). When OG B0T can't answer properly it tells the Boss what went wrong, in the same
// chat. The server only sends it to the Boss, it is never saved in the room, and it never holds a key. Pure.

export const SLOW_REPLY_MS = 12_000;

export type ReplyCheck = {
  /** ai: an AI wrote it. house: a ready line stood in. none: nothing was said. */
  said: "ai" | "house" | "none";
  ms: number;
  /** Who was tried, and what each one said. */
  trace: string[];
  problems: string[];
};

/** Anything that looks like a key or a web address's secrets comes out. */
export const scrub = (t: string) =>
  t
    .replace(/https?:\/\/\S+/g, "[address]")
    .replace(/\b(?=\w*\d)[A-Za-z0-9_-]{24,}\b/g, "[hidden]")
    .slice(0, 160);

/** What to tell the Boss, or null when the reply went fine. */
export function hiddenNote(c: ReplyCheck): string | null {
  const slow = c.ms >= SLOW_REPLY_MS;
  if (c.said === "ai" && !slow && !c.problems.length) return null;
  const lines = [
    c.said === "none"
      ? "I didn't answer that one."
      : c.said === "house"
        ? "No AI answered, so I used one of my ready lines."
        : slow
          ? "I answered, but slowly."
          : "I answered, but something went wrong.",
    `Time: ${(c.ms / 1000).toFixed(1)}s.`,
  ];
  if (!c.trace.length) lines.push("No AI was even asked.");
  else lines.push(...c.trace.slice(0, 8).map((t) => `• ${scrub(t)}`));
  if (c.trace.length > 8) lines.push(`• and ${c.trace.length - 8} more tries`);
  lines.push(...c.problems.slice(0, 4).map((p) => `Problem: ${scrub(p)}`));
  return lines.join("\n");
}
