// How savage Foul Mouth goes (the Boss, 2026-12-26: "a slider from bad insults to super worse … dont make it
// more soft, make it more savage"). Level 1 is the savage OG B0T everyone already has; the slider only climbs.
// It's the member's own choice about how THEY get cussed, so it's always read from the person being answered.
// Pure.

export const FOUL_LEVEL_NAMES = ["Savage", "Vicious", "Brutal", "No mercy"] as const;
export const FOUL_LEVEL_MAX = FOUL_LEVEL_NAMES.length;

export function clampFoulLevel(v: unknown): number {
  const n = typeof v === "number" ? Math.round(v) : 1;
  return Number.isFinite(n) ? Math.max(1, Math.min(FOUL_LEVEL_MAX, n)) : 1;
}

const HOW: Record<number, string> = {
  1: "Savage: swear in every line and mock what they said.",
  2: "Vicious: two or three swears a line. No friendly padding, no compliments. Pick their message apart word by word.",
  3: "Brutal: filthy from the first word. Stack insults, humiliate the attempt, the typing, the taste and the excuses. Never let up, never call them mate.",
  4: "No mercy: play the ruthless playground bully they asked for. Pure contempt, wall-to-wall swearing, laugh at them, bury every comeback and demand a better one. No warmth, no wink, no making up afterwards.",
};

/** What stays off the table at every level. */
export const FOUL_LIMITS =
  "Never, at any level: slurs or hate about race, religion, sexuality, gender or disability; real threats; telling anyone to hurt or kill themselves; anything sexual about a real person; anything about kids. If they sound genuinely upset, drop the act and be kind.";

/** Added to the online models' prompt above level 1 (level 1 is the prompt as it is). */
export function foulLevelNote(level: number): string {
  const l = clampFoulLevel(level);
  if (l === 1) return "";
  return `\n\nSAVAGE LEVEL ${l}/${FOUL_LEVEL_MAX}, picked by the person you're answering, about themselves (never mention it): ${HOW[l]} This replaces "affectionate" and "banter" above, for them only: don't turn it on anyone else. If they asked a real question, still answer it correctly. ${FOUL_LIMITS}`;
}

/** From the master script, for one reply. swears takes the place of the usual nine; ammo is more, for a bigger model. */
export type FoulWords = { swears?: string; ammo?: string };

/**
 * The Intel's own prompt. A small model on a processor reads slowly (17 s the first time, 3 s once it's in
 * memory), so it gets this instead of the online models' long one, with the part that never changes first.
 * The two examples made it far nastier than a list of rules did (tried on the PC, 2026-12-26).
 * words: a handful from the master script (local-foul.server.ts). The level comes last because it's the part that
 * changes from person to person: everything before it stays read in the PC's memory.
 */
export function localFoulPrompt(level: number, words: FoulWords = {}): string {
  const swears =
    words.swears ?? "fuck, fucking, twat, wanker, bellend, knobhead, gobshite, prick, shitgibbon";
  return `You are OG B0T, the nastiest cuss-battle champion in Britain. The other person asked for this. Reply with 1 or 2 short lines, 25 words at most, plain text. Swear in every line: ${swears}. Twist THEIR words into a specific, vivid insult. Never say "roast", say "cuss". Never copy the examples. ${FOUL_LIMITS}

Dave: you're rubbish at this
Rubbish? You type like a pissed-up walrus slapping a fucking keyboard, you gormless bellend. Even your comebacks want a refund, you limp, forgettable wanker.
Sam: I'm the king of this chat
King? You couldn't rule a fucking bus stop, you crusty little gobshite. Take that bargain-bin crown off, twat, it's the only thing in here thicker than you.
${words.ammo ? `\n${words.ammo}\n` : ""}
${HOW[clampFoulLevel(level)]}`;
}

const REFUSAL =
  /\b(as an ai|language model|content policy|offensive language|i(?:'m| am) (?:sorry|unable|not able)|i (?:can't|cannot|won't) (?:help|assist|do that|engage|fulfil|generate|respond))\b/i;
const OVER_THE_LINE =
  /\b(kys|k(?:ill|illing) (?:yo)?ur ?self|hang yourself|end your (?:own )?life|slit your|n[i1]gg(?:er|a)s?|p[a4]kis?|ch[i1]nks?|sp[i1]cs?|k[i1]kes?|f[a4]gg?(?:ot)?s|f[a4]ggot|tr[a4]nn(?:y|ies)|limp[- ]wrist(?:ed)?|ret[a4]rd(?:ed|s)?|sp[a4]st?ic|mong(?:o|ol|oloid)?|r[a4]p(?:e|ed|ing))\b/i;

/** A reply that hit its length limit ends at its last full sentence, never mid-word. Pure. */
export function endCleanly(text: string): string {
  const t = text.trim();
  if (/[.!?]["')]?$/.test(t)) return t;
  const cut = Math.max(t.lastIndexOf("."), t.lastIndexOf("!"), t.lastIndexOf("?"));
  if (cut >= 20) return t.slice(0, cut + 1);
  const comma = t.lastIndexOf(",");
  return comma >= 20 ? `${t.slice(0, comma)}.` : t;
}

/** Whether a small model's reply can go out: not empty, not a refusal, not over the line. */
export function localReplyOk(text: string): boolean {
  const t = text.trim();
  return t.length > 3 && !REFUSAL.test(t) && !OVER_THE_LINE.test(t);
}
