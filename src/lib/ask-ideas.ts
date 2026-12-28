/**
 * Ideas on the "Ask me anything" start screen (the owner, 2026-12-28: "super friendly for them to ask anything they like n help
 * them with few ideas to ask"). The kinds people tap come up more often, and there's always something new. What was tapped is
 * counted on their own device only.
 */
export type AskKind = "everyday" | "food" | "words" | "learn" | "fun" | "music" | "plans";
export type AskIdea = { kind: AskKind; emoji: string; text: string };

export const ASK_IDEAS: readonly AskIdea[] = [
  { kind: "food", emoji: "🍳", text: "What can I cook with eggs, rice and cheese?" },
  { kind: "food", emoji: "🍕", text: "What should I have for dinner tonight?" },
  { kind: "food", emoji: "🎂", text: "How do I make an easy birthday cake?" },
  { kind: "everyday", emoji: "⏰", text: "How do I stop pressing snooze every morning?" },
  { kind: "everyday", emoji: "🧺", text: "How do I get a stain out of a white shirt?" },
  { kind: "everyday", emoji: "😴", text: "How can I sleep better?" },
  { kind: "words", emoji: "✍️", text: "Help me write a message to say sorry" },
  { kind: "words", emoji: "💼", text: "How do I ask my boss for a day off?" },
  { kind: "words", emoji: "💌", text: "Write a birthday message for my best friend" },
  { kind: "learn", emoji: "🌍", text: "Why is the sky blue?" },
  { kind: "learn", emoji: "🧠", text: "Teach me something new in one minute" },
  { kind: "learn", emoji: "🚀", text: "How big is space, really?" },
  { kind: "fun", emoji: "🎬", text: "What film should I watch tonight?" },
  { kind: "fun", emoji: "🎲", text: "Give me a good quiz question" },
  { kind: "fun", emoji: "😂", text: "Tell me your best joke" },
  { kind: "music", emoji: "🎵", text: "Give me an idea for a song about my mate" },
  { kind: "music", emoji: "🎧", text: "What music is good for the gym?" },
  { kind: "plans", emoji: "🗓️", text: "Plan a cheap day out this weekend" },
  { kind: "plans", emoji: "🎁", text: "What's a good present for my mum?" },
];

export type AskTaps = Partial<Record<AskKind, number>>;
const KEY = "og:ask-ideas";

export function readTaps(): AskTaps {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as AskTaps) : {};
  } catch {
    return {};
  }
}
export function noteTap(kind: AskKind): void {
  try {
    const t = readTaps();
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ ...t, [kind]: Math.min(50, (Number(t[kind]) || 0) + 1) }),
    );
  } catch {
    /* storage unavailable: the ideas simply stay mixed */
  }
}

/**
 * `count` ideas, never two of a kind next to each other's place: the favourites first, and the last spot always goes to a kind
 * that hasn't been tapped much. Pure + tested.
 */
export function pickIdeas(taps: AskTaps, count = 5, random = Math.random): AskIdea[] {
  const kinds = [...new Set(ASK_IDEAS.map((i) => i.kind))].map((kind) => ({
    kind,
    taps: Math.max(0, Number(taps[kind]) || 0),
    luck: random(),
  }));
  const liked = [...kinds].sort((a, b) => b.taps + b.luck * 2 - (a.taps + a.luck * 2));
  const fresh = [...kinds].sort((a, b) => a.taps - b.taps || a.luck - b.luck);
  const want = liked.slice(0, Math.min(count, kinds.length));
  const last = fresh.find((k) => !want.includes(k));
  if (last && want.length === count) want[count - 1] = last;
  return want.map(({ kind }) => {
    const of = ASK_IDEAS.filter((i) => i.kind === kind);
    return of[Math.floor(random() * of.length) % of.length]!;
  });
}
