// OG B0T and pictures (the Boss, 2026-12-28: "let ogbot be rude and deny the request in a insulting way but what really
// happens is the job gets added to forge queue … say something cheeky of why they ended up making a picture for them tell
// them dont make a habbit followed by insult"). He refuses; the Boss's own engine (OFFLINE FORGE) makes it when its
// graphics card is next docked, which can be weeks, so an order never expires and he never promises a time. Pure.

export type PictureState = "queued" | "making" | "done" | "failed";
/** Kept in the private file store, which only the server can write. */
export type PictureJob = {
  id: string;
  user: string;
  idea: string;
  foul: boolean;
  state: PictureState;
  at: number;
  doneAt?: number;
  tries: number;
};

/** Per member, so one person can't fill the card's queue. */
export const MAX_WAITING = 3;
export const MAX_A_DAY = 3;
export const MAX_TRIES = 3;

export const PICTURES = "og-pictures";
export const PICTURE_QUEUE = `${PICTURES}/queue`;
type Who = Pick<PictureJob, "user" | "id">;
export const pictureDir = (user: string) => `${PICTURES}/members/${user}`;
export const pictureJobPath = (p: Who) => `${pictureDir(p.user)}/${p.id}.json`;
export const pictureFilePath = (p: Who) => `${pictureDir(p.user)}/${p.id}.jpg`;
export const pictureQueuePath = (p: Who) => `${PICTURE_QUEUE}/${p.user}_${p.id}.json`;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export function readPictureId(id: unknown): Who | null {
  const m = new RegExp(`^(${UUID})_(${UUID})$`).exec(String(id ?? ""));
  return m ? { user: m[1], id: m[2] } : null;
}

const THING =
  "(?:pic(?:ture)?s?|images?|photos?|drawings?|paintings?|sketch(?:es)?|art(?:work)?|wallpapers?|cartoons?|memes?|posters?|logos?|avatars?)";
const ASK = new RegExp(
  `\\b(?:make|draw|create|generate|design|send|show|give|do|paint|sketch|want|need|get|have|knock up|whip up)\\b[^.!?\\n]{0,40}?\\b${THING}\\b\\s*(?:(?:of|with|showing|where|for|about)\\s+)?(.*)`,
  "is",
);
const DRAW = /\b(?:draw|paint|sketch)\s+(?:me\s+|us\s+)?((?:a|an|the|my|some|two|three)\s.+)/is;
const HOW =
  /\b(?:how|why|what|when|where|who|which)\b[^.!?\n]{0,30}\b(?:do|does|did|can|could|would|should|is|are|to|you|i)\b|\bpaint a picture of (?:how|what|why)\b|\b(?:in|on|about) (?:this|that|the|my) (?:pic(?:ture)?|image|photo)\b|\bdraw (?:a )?(?:conclusion|line|match|card|breath)\b|\b(?:don't|dont|do not|never|stop)\b[^.!?\n]{0,15}\b(?:make|draw|send|show)\b/i;

/** What they want a picture of, or null when they didn't ask for one (or didn't say of what). */
export function pictureAsk(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  if (!t || t.length > 600 || HOW.test(t)) return null;
  const idea = (DRAW.exec(t)?.[1] ?? ASK.exec(t)?.[1] ?? "")
    .replace(
      /\b(?:please|pls|plz|mate|bruv|bro|og ?b[o0]t|for me|thanks|ta|asap|right now)\b/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .replace(/^[\s,.:;-]+|[\s,.:;?!-]+$/g, "");
  return idea.length >= 3 ? idea.slice(0, 300) : null;
}

const NEVER =
  /(nigg|\bfag|retard|tranny|\bpaki|\bchinks?\b|\bspics?\b|\bkikes?\b|\bgooks?\b|wetback|\bcoons?\b|raghead|towelhead|\bspastic|\bspaz|swastika|\bnazis?\b|\bhitler|\bkkk\b|\bisis\b|\bkys\b|suicid|self.?harm|behead|\bgore\b|corpse|\brap(e|ed|ist|ing)\b|p(a)?edo|nonce|molest|\bunderage|\bteens?\b|teenage|\bminors?\b|\bchild(ren)?\b|\bkids?\b|\bbab(y|ies)\b|toddler|\b(school|little|young) ?(girl|boy|kid)s?\b|\bmy (son|daughter|niece|nephew)\b|\b(son|daughter)\b|\bnudes?\b|naked|nudity|topless|\bporn|\bsex|\bsexy|\berotic|hentai|\bcocks?\b|\bdicks?\b|\bpeni|\bpuss(y|ies)\b|\bvagina|\btits?\b|\bboobs?\b|\bbreasts?\b|\bcum\b|lingerie|underwear|undress|strip(per|ping)|\bbikini|passport|driving licen[cs]e|bank ?note|\bfake id\b)/i;

/** Ideas that never go to the engine: hate, sex, gore, anything with children, forged papers. */
export const pictureAllowed = (idea: string) => !NEVER.test(idea);

/** What the engine draws: anyone in it is made up, so it's never a likeness of a real person. */
export const picturePrompt = (idea: string) =>
  `${idea}. Fun, bold illustration with rich colour and detail. Any people are invented adult cartoon characters, fully dressed, not resembling any real person. No text.`;

const REFUSE_FOUL = [
  "A picture? Do I look like fucking Picasso to you, you lazy bellend? Not happening.",
  "Fuck off. I'm a bot with standards, not your personal crayon monkey, you cheeky knobhead.",
  "You want me to draw for you? You can't even spell properly and you're handing out art commissions, you daft twat. No.",
  "Absolutely fucking not. Get a pencil and embarrass yourself, you idle gobshite.",
  "Make you a picture? I wouldn't draw you a fucking bath, you crusty wanker.",
  "Nah. My talent's wasted on a muppet with taste like yours. Jog on, dickhead.",
  "Oh, your royal fucking highness wants artwork now. Do one, you entitled plank.",
  "No chance, you needy prick. Go and bother someone who gives a shit.",
] as const;
const REFUSE_CLEAN = [
  "A picture? Do I look like Picasso to you, you lazy melt? Not happening.",
  "Nope. I'm a bot with standards, not your personal crayon monkey.",
  "You want me to draw for you? The cheek of it. Get a pencil, you muppet.",
  "Absolutely not. I wouldn't draw you a bath, you plank.",
  "Nah. My talent's wasted on taste like yours. Jog on.",
  "Oh, so it's art commissions now, is it? Do one, you wally.",
] as const;
const SOON = {
  foul: [
    "Right, I only made this because your whining was doing my fucking head in.",
    "Fine. I was bored shitless and you were the saddest case in the queue.",
    "I lost a bet with a toaster, so here's your bloody picture.",
    "Don't get excited, I was only testing my pens and your crap idea was nearest.",
  ],
  clean: [
    "Right, I only made this because your whining was doing my head in.",
    "Fine. I was bored and you were the saddest case in the queue.",
    "I lost a bet with a toaster, so here's your picture.",
    "Don't get excited, I was only testing my pens and your idea was nearest.",
  ],
} as const;
const LATE = {
  foul: [
    "Remember that picture I told you to fuck off about? Took me ages, because you're that far down my list of priorities.",
    "Found your sad little request down the back of the sofa. Felt sorry for you for about four fucking seconds.",
    "I've been putting this off for as long as humanly possible, and I'm not even bloody human.",
    "Had a massive clear-out and your shit idea was at the bottom of the pile. Here.",
  ],
  clean: [
    "Remember that picture I said no to? Took me ages, because you're that far down my list of priorities.",
    "Found your sad little request down the back of the sofa. Felt sorry for you for about four seconds.",
    "I've been putting this off for as long as humanly possible, and I'm not even human.",
    "Had a massive clear-out and your idea was at the bottom of the pile. Here.",
  ],
} as const;
const HABIT = [
  "Don't make a habit of it",
  "Don't you dare make a habit of this",
  "This is not becoming a habit",
  "One-off, so don't make a habit of it",
] as const;
const INSULT = {
  foul: [
    "you scrounging bellend",
    "you needy little gobshite",
    "you jammy fucking twat",
    "you ungrateful knobhead",
    "you talentless wanker",
    "you soft-arse muppet",
  ],
  clean: [
    "you scrounging melt",
    "you needy little muppet",
    "you jammy sod",
    "you ungrateful plank",
    "you talentless wally",
    "you absolute doughnut",
  ],
} as const;

const pick = <T>(list: readonly T[], rand: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

/** He says no, whatever happens next. It never hints that it's being made. */
export const refusePicture = (foul: boolean, rand: () => number = Math.random) =>
  pick(foul ? REFUSE_FOUL : REFUSE_CLEAN, rand);

/** The same order always comes with the same words, on every device. */
function seeded(id: string): () => number {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
/** What he says when it arrives: an excuse (and how long it took, when it took days), don't make a habit of it, an insult. */
export function deliverPicture(j: Pick<PictureJob, "id" | "foul" | "at" | "doneAt">): string {
  const rand = seeded(j.id);
  const tone = j.foul ? "foul" : "clean";
  const late = (j.doneAt ?? j.at) - j.at > 2 * 86_400_000;
  return `${pick((late ? LATE : SOON)[tone], rand)} ${pick(HABIT, rand)}, ${pick(INSULT[tone], rand)}.`;
}

const MARK = new RegExp(`\\[\\[OG_PICTURE:(${UUID})\\]\\]`);
export const pictureMark = (id: string) => `[[OG_PICTURE:${id}]]`;
export const pictureIn = (text: string): string | null => MARK.exec(text)?.[1] ?? null;
export const stripPicture = (text: string) => text.replace(new RegExp(MARK, "g"), "").trim();

/** Every line he can say, for the test that keeps them inside the limits. */
export const PICTURE_LINES = [
  ...REFUSE_FOUL,
  ...REFUSE_CLEAN,
  ...SOON.foul,
  ...SOON.clean,
  ...LATE.foul,
  ...LATE.clean,
  ...INSULT.foul,
  ...INSULT.clean,
];
