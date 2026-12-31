/**
 * OG B0T's looks and the made-up people he disses (the Boss, 2026-12-31: "lets keep a updated persona and
 * characters gallery in one. Make it unique to each other"). This is the only list: a new film's character is one
 * entry here plus one picture in src/assets/characters/<id>.webp (3:4, about 40 KB).
 *
 * Rules: OG B0T's face, smashed TV and claws never change, only his outfit. Everyone else is invented, never a real
 * person. Under-18s can see this page, so every word stays clean. Children's brands never appear here.
 */
export type CharacterGroup = "og" | "family" | "out";

export type Character = {
  id: string;
  group: CharacterGroup;
  name: string;
  /** Four words or so, on the card. */
  hook: string;
  persona: string;
  /** Three short facts, different for everyone. */
  facts: { label: string; text: string }[];
  catchphrase: string;
  /** The film they're from. */
  film: string;
  /** Their own glow. */
  color: string;
  /** What the picture shows, for screen readers. */
  alt: string;
  /** The button, and the story the song wizard starts with (the visitor changes it). */
  cta: string;
  story: string;
};

export const GROUPS: { id: "all" | CharacterGroup; label: string }[] = [
  { id: "all", label: "Everyone" },
  { id: "og", label: "OG B0T" },
  { id: "family", label: "The family" },
  { id: "out", label: "Out and about" },
];

export const CHARACTERS: readonly Character[] = [
  {
    id: "og-original",
    group: "og",
    name: "OG B0T",
    hook: "The one and only",
    persona:
      "He went head first through a telly in 1987 and never took it off. Now he lives in the static, listens to everyone's nonsense and turns it into bars.",
    facts: [
      { label: "Weapon", text: "Ten steel claws and a microphone" },
      { label: "Weakness", text: "Somebody finding the remote" },
      { label: "Hates", text: "People who say 'no offence'" },
    ],
    catchphrase: "Dissed by OG B0T. Next.",
    film: "In every film",
    color: "#38bdf8",
    alt: "OG B0T in a ripped grey top, his red grinning face smashed through a chrome television, steel claws spread, blue flames",
    cta: "Get someone dissed",
    story: "They think they're brilliant at everything. They are not. Here's what they're like: ",
  },
  {
    id: "og-long-wait",
    group: "og",
    name: "Long Wait OG",
    hook: "Beard down to the floor",
    persona:
      "Somebody told him 'five minutes, mate'. That was a very long time ago. The bench has moss on it and so does he.",
    facts: [
      { label: "Weapon", text: "A pocket watch and a deep sigh" },
      { label: "Weakness", text: "Comfy slippers" },
      { label: "Hates", text: "'Just leaving now x'" },
    ],
    catchphrase: "I was young when you said that.",
    film: "5 Minutes Away",
    color: "#a8b3c7",
    alt: "OG B0T on a park bench in a cardigan and slippers with a grey beard reaching the ground",
    cta: "Diss someone who's always late",
    story:
      "They are always late. They say they're five minutes away while they're still in the shower. Best excuse so far: ",
  },
  {
    id: "og-king-of-diy",
    group: "og",
    name: "King of DIY",
    hook: "Paper crown, bent screw",
    persona: "One little shelf. That's all anyone asked for. The shelf is up. The roof is not.",
    facts: [
      { label: "Weapon", text: "A hammer, used for everything" },
      { label: "Weakness", text: "Reading the instructions" },
      { label: "Proudest build", text: "A chair with nine wonky legs" },
    ],
    catchphrase: "It's meant to look like that.",
    film: "King Of DIY",
    color: "#facc15",
    alt: "OG B0T in paint-splashed jeans and a tool belt with a golden paper crown on his television, holding a hammer",
    cta: "Diss a DIY disaster",
    story: "They think they can fix anything. They can't. The last thing they 'fixed' was: ",
  },
  {
    id: "og-chef",
    group: "og",
    name: "Chef OG",
    hook: "Smoke alarm is the timer",
    persona:
      "He only put the hat on to survive Brenda's kitchen. Two weeks later he has one star: it's what he sees after a mouthful.",
    facts: [
      { label: "Weapon", text: "A saucepan nobody will ever scrub clean" },
      { label: "Weakness", text: "Seconds" },
      { label: "Signature dish", text: "Toast, but angry" },
    ],
    catchphrase: "Chew faster, it can smell fear.",
    film: "Your Mum's Cooking",
    color: "#fb923c",
    alt: "OG B0T in a burnt chef's jacket and tall white hat holding a smoking saucepan",
    cta: "Diss a terrible cook",
    story: "Their cooking is a crime scene. The worst thing they ever made was: ",
  },
  {
    id: "og-bus-driver",
    group: "og",
    name: "Driver OG",
    hook: "Next stop: your feelings",
    persona:
      "He took over the night bus because the last driver ate his own hat in despair. No phones on loud. No exceptions. No brakes on the opinions.",
    facts: [
      { label: "Weapon", text: "The door button" },
      { label: "Weakness", text: "A nice thank you, driver" },
      { label: "Route", text: "Round and round until you apologise" },
    ],
    catchphrase: "Headphones on, or you're walking.",
    film: "Loudspeaker",
    color: "#ef4444",
    alt: "OG B0T in a navy bus driver's uniform and peaked cap, claws raised",
    cta: "Diss a noisy passenger",
    story: "They have no idea how loud they are. The last thing they made everyone listen to was: ",
  },
  {
    id: "og-new-year",
    group: "og",
    name: "Party OG",
    hook: "Sequins and no mercy",
    persona:
      "He turns up at midnight in sequins, collects everybody's resolutions and reads them out loud on the second of January.",
    facts: [
      { label: "Weapon", text: "A list of what you promised last year" },
      { label: "Weakness", text: "Confetti in the aerials" },
      { label: "Own resolution", text: "None. Already perfect" },
    ],
    catchphrase: "New year, same you.",
    film: "New Year New Me",
    color: "#c084fc",
    alt: "OG B0T in a silver sequin jacket and party hat with confetti falling",
    cta: "Roast a resolution",
    story:
      "This year they promised to change everything. By the second of January they had already: ",
  },
  {
    id: "mum",
    group: "family",
    name: "Brenda",
    hook: "Sets water on fire",
    persona:
      "Your mum, everybody's mum. Rollers in, gloves on, absolutely certain it's 'just a bit crispy'. The rats packed their suitcases and left.",
    facts: [
      { label: "Weapon", text: "A pie that goes through doors" },
      { label: "Weakness", text: "Recipes" },
      { label: "Ruined so far", text: "Soup, salad and one glass of water" },
    ],
    catchphrase: "You'll eat it and you'll like it.",
    film: "Your Mum's Cooking",
    color: "#f472b6",
    alt: "A proud woman in pink hair rollers and a leopard print dressing gown holding a flaming saucepan",
    cta: "Diss your mum's cooking",
    story: "My mum's cooking is legendary for the wrong reasons. Her famous dish is: ",
  },
  {
    id: "dad",
    group: "family",
    name: "Keith",
    hook: "Lost on his own drive",
    persona:
      "Forty years on the road and he has never once been where he meant to go. Won't ask for directions. Won't admit that's the sea.",
    facts: [
      { label: "Weapon", text: "A steering wheel with no car on it" },
      { label: "Weakness", text: "Roundabouts" },
      { label: "Parking style", text: "Diagonal, across four" },
    ],
    catchphrase: "I know a shortcut.",
    film: "Your Dad's Driving",
    color: "#f87171",
    alt: "A panicking red-faced man in a white football shirt holding a steering wheel that has come off",
    cta: "Diss your dad's driving",
    story: "My dad thinks he's a brilliant driver. The last time he drove us anywhere: ",
  },
  {
    id: "grandad",
    group: "family",
    name: "Norman",
    hook: "Invented soggy bread",
    persona:
      "Trousers up to his chest and a business plan on the back of a bus ticket. Every idea is worth millions, according to Norman.",
    facts: [
      { label: "Weapon", text: "Eyebrows with their own weather" },
      { label: "Weakness", text: "Anyone asking 'but why?'" },
      { label: "Latest idea", text: "Chairs made of bread" },
    ],
    catchphrase: "They laughed at the wheel, too.",
    film: "Your Grandad's Business Ideas",
    color: "#84cc16",
    alt: "A skinny old man in a flat cap with his belt up to his chest, proudly holding up a slice of soggy bread",
    cta: "Diss a genius idea",
    story: "They've got a new business idea every week. The latest one is: ",
  },
  {
    id: "brother",
    group: "family",
    name: "Kyle",
    hook: "Raw middle, charcoal outside",
    persona:
      "Bought tongs once and now he's a grill master. Odd socks, one eyebrow left and a queue of people who suddenly aren't hungry.",
    facts: [
      { label: "Weapon", text: "A burger you could build with" },
      { label: "Weakness", text: "Fire" },
      { label: "Says it's", text: "'Smoky'" },
    ],
    catchphrase: "Trust me, that's flavour.",
    film: "The Charcoal Catastrophe",
    color: "#f97316",
    alt: "A confused young man in an orange puffer jacket holding a tray of burnt sausages",
    cta: "Diss your brother",
    story: "My brother thinks he's a grill master. At the last barbecue he: ",
  },
  {
    id: "cousin",
    group: "family",
    name: "Cousin Gaz",
    hook: "Mullet since birth",
    persona:
      "Ruins every family photo by being in it. The camera went to therapy. Gaz went home with everyone's leftovers.",
    facts: [
      { label: "Weapon", text: "A jumper with a turnip on it" },
      { label: "Weakness", text: "Paying for anything" },
      { label: "Record", text: "Ninety cups from one teabag" },
    ],
    catchphrase: "Get my good side. Keep looking.",
    film: "The Family Photo",
    color: "#d97706",
    alt: "A sour-faced man with a ginger mullet and a turnip jumper, framed by an empty golden picture frame",
    cta: "Diss your cousin",
    story: "There's one in every family photo, and ours is: ",
  },
  {
    id: "great-aunt",
    group: "family",
    name: "Aunt Doreen",
    hook: "Mirrors run from her",
    persona:
      "She doesn't gossip, she 'just thinks you should know'. One look and your haircut apologises.",
    facts: [
      { label: "Weapon", text: "A tut you can hear next door" },
      { label: "Weakness", text: "Being told she looks well" },
      { label: "Broken mirrors", text: "Eleven, all on purpose" },
    ],
    catchphrase: "Is that what you're wearing?",
    film: "The Family Photo",
    color: "#a855f7",
    alt: "A stern white-haired woman in a long purple coat holding up a hand mirror",
    cta: "Diss a gossip",
    story: "They know everybody's business. The latest thing they 'just happened to hear' was: ",
  },
  {
    id: "neighbour",
    group: "out",
    name: "Ladder Larry",
    hook: "Borrowed it. Forever",
    persona:
      "Your ladder. Your barbecue. Your nan. If it isn't nailed down, Larry only needs it for ten minutes.",
    facts: [
      { label: "Weapon", text: "'You're not using it, are you?'" },
      { label: "Weakness", text: "A closed door" },
      { label: "Shed", text: "Full. None of it his" },
    ],
    catchphrase: "I'll drop it back tomorrow.",
    film: "Where's My Ladder",
    color: "#22c55e",
    alt: "A shifty man in an orange bobble hat and green fleece sneaking off with a ladder",
    cta: "Diss a borrower",
    story: "They borrow everything and nothing ever comes back. They still have my: ",
  },
  {
    id: "loudspeaker",
    group: "out",
    name: "Loud Lee",
    hook: "Whole bus knows his business",
    persona:
      "Holds the phone like a slice of toast and shares every call with forty strangers. We all know about the rash, Lee.",
    facts: [
      { label: "Weapon", text: "Full volume, no headphones" },
      { label: "Weakness", text: "Tunnels" },
      { label: "Seat", text: "Always right behind you" },
    ],
    catchphrase: "NAH, I'M ON THE BUS.",
    film: "Loudspeaker",
    color: "#8b5cf6",
    alt: "A smug man in a shiny purple puffer jacket laughing loudly into a phone held in front of his mouth",
    cta: "Diss a loudmouth",
    story: "They're on loudspeaker everywhere they go. Thanks to them the whole bus now knows: ",
  },
  {
    id: "bus-nan",
    group: "out",
    name: "Handbag Hilda",
    hook: "Four foot ten of trouble",
    persona:
      "Butter wouldn't melt, until somebody takes the priority seat. Nobody knows what's in the bag. Nobody has asked twice.",
    facts: [
      { label: "Weapon", text: "The bag" },
      { label: "Weakness", text: "A window seat and a mint" },
      { label: "Undefeated", text: "Since 1961" },
    ],
    catchphrase: "Move your feet, sunshine.",
    film: "Loudspeaker",
    color: "#fb7185",
    alt: "A tiny fierce old lady with white curly hair swinging a giant handbag",
    cta: "Diss a tiny terror",
    story: "They look sweet, but they run everything. Nobody messes with them because: ",
  },
  {
    id: "new-year-new-me",
    group: "out",
    name: "January Jeff",
    hook: "Gym on Monday. Which Monday?",
    persona:
      "Bought the tracksuit, the headband and the blender. Lasted until lunch. The trifle was 'for the family'.",
    facts: [
      { label: "Weapon", text: "A brand new membership card" },
      { label: "Weakness", text: "Custard" },
      { label: "Furthest run", text: "To the fridge, in bare feet" },
    ],
    catchphrase: "It starts tomorrow.",
    film: "New Year New Me",
    color: "#2dd4bf",
    alt: "A guilty man with a moustache in a purple tracksuit and headband holding an enormous trifle, spoon in his mouth",
    cta: "Diss a gym dodger",
    story: "New year, new them, they said. It lasted until: ",
  },
  {
    id: "late-mate",
    group: "out",
    name: "Five-Minute Fin",
    hook: "Still in the shower",
    persona:
      "He's on his way. He's round the corner. He's in a towel. Turned up to his own wedding halfway through the cake.",
    facts: [
      { label: "Weapon", text: "'Traffic was mad'" },
      { label: "Weakness", text: "Clocks" },
      { label: "Actually", text: "Hasn't got a car" },
    ],
    catchphrase: "Five minutes away, bro.",
    film: "5 Minutes Away",
    color: "#a3e635",
    alt: "A relaxed man in a lime tracksuit with a towel round his hair, on the phone",
    cta: "Diss your late mate",
    story: "My mate is always 'five minutes away'. The latest he has ever been was: ",
  },
  {
    id: "goose",
    group: "out",
    name: "Honk",
    hook: "One kazoo. No manners",
    persona:
      "Got on at the depot, never bought a ticket and hasn't stopped playing. Easily the best musician on the bus.",
    facts: [
      { label: "Weapon", text: "The kazoo" },
      { label: "Weakness", text: "Bread" },
      { label: "Number ones", text: "None yet. Watch this space" },
    ],
    catchphrase: "HONK.",
    film: "Loudspeaker",
    color: "#e2e8f0",
    alt: "A big proud white goose with a kazoo in its beak",
    cta: "Diss a noisy pet",
    story: "Our pet runs the house. The worst thing they've ever done is: ",
  },
  {
    id: "blue-cat",
    group: "out",
    name: "Blue Kevin",
    hook: "Was ginger this morning",
    persona:
      "Fell asleep next to a man with a paint roller. He hasn't forgiven anyone and he knows where the shoes are kept.",
    facts: [
      { label: "Weapon", text: "Silent staring" },
      { label: "Weakness", text: "A cardboard box" },
      { label: "Revenge", text: "Ongoing" },
    ],
    catchphrase: "You'll sleep eventually.",
    film: "King Of DIY",
    color: "#0ea5e9",
    alt: "A furious fat cat painted bright blue, sitting in a puddle of blue paint",
    cta: "Diss a grumpy one",
    story: "They're in a mood from the moment they wake up. What set them off last time was: ",
  },
];

const PICTURES = import.meta.glob<string>("@/assets/characters/*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});

/** The character's own picture. */
export function characterPicture(id: string): string | undefined {
  const file = Object.keys(PICTURES).find((p) => p.endsWith(`/${id}.webp`));
  return file ? PICTURES[file] : undefined;
}
