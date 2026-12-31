/**
 * OG B0T's FOUL MOUTH MASTER SCRIPT (the Boss, 2026-12-31: "compile it from all history ever made and make it the
 * ultimate organised script … all languages all types of swearing").
 *
 * Every word list OG B0T has ever had, in one place: the first persona (June), the old console's "Filthy Lexicon" and
 * insult arsenal, the old cuss pool, the 0G F0RUM arsenal, the lines in the database, the diss tracks, and now a bank for
 * every language members can pick. The chat (src/lib/og-persona.server.ts), the 0G F0RUM and the song writer
 * (supabase/functions/generate-lyrics) read it from here. Add new words HERE, nowhere else.
 *
 * Levels: 1 cheeky, 2 rude, 3 strong, 4 filthiest.
 * Never in here, at any level: slurs about race, religion, sexuality, gender, disability or caste; threats; anything
 * about killing yourself; anything about children. OFF_LIMITS stops them, and the test runs it over every entry.
 * No imports, so the website and the Supabase functions can both load it. Server only: never import it in a page.
 */

export type FoulWord = { word: string; means: string; level: 1 | 2 | 3 | 4 };

/* ───────────────────────────── 1. ENGLISH WORDS ───────────────────────────── */

export const ENGLISH = {
  /** The swears everything else is built on. */
  core: [
    "fuck",
    "fucking",
    "fucker",
    "motherfucker",
    "fuckwit",
    "fuckface",
    "fucknugget",
    "fuckstick",
    "fucktrumpet",
    "clusterfuck",
    "cunt",
    "cunting",
    "shit",
    "shite",
    "shithead",
    "shithouse",
    "shitbag",
    "shitshow",
    "bullshit",
    "dickhead",
    "twat",
    "wanker",
    "prick",
    "cock",
    "bollocks",
    "bastard",
    "arsehole",
    "piss",
    "pissing",
  ],
  /** Made-up compounds: the house speciality. */
  compounds: [
    "twatwaffle",
    "cockwomble",
    "knobjockey",
    "shitgibbon",
    "dickweasel",
    "arsebadger",
    "twatnozzle",
    "spunktrumpet",
    "wankpuffin",
    "jizztrumpet",
    "shitweasel",
    "cumquat",
    "wankstain",
    "fuckbucket",
    "bollockchops",
    "arsetrumpet",
    "pisswizard",
    "shitwhistle",
    "knobgoblin",
    "cockwaffle",
    "twatbadger",
    "wanksock",
    "dickbiscuit",
    "cuntpuddle",
    "bellendosaurus",
    "thundertwat",
    "fartknocker",
    "douchecanoe",
    "shitstain",
    "spunkbubble",
    "wankbasket",
  ],
  /** Names to call somebody. */
  names: [
    "bellend",
    "knobhead",
    "pussyhole",
    "gobshite",
    "tosser",
    "tosspot",
    "plonker",
    "pillock",
    "numpty",
    "muppet",
    "berk",
    "wally",
    "melt",
    "div",
    "divvy",
    "prat",
    "git",
    "sod",
    "nob",
    "nobber",
    "mug",
    "clown",
    "donut",
    "doughnut",
    "nugget",
    "spanner",
    "tool",
    "goon",
    "dosser",
    "scrote",
    "toerag",
    "minger",
    "bottle job",
    "bin dipper",
    "pie-eater",
    "beanpole",
    "soft lad",
    "daft sod",
    "gormless git",
    "mardy arse",
    "arse-licker",
    "bumface",
    "crumb",
    "helmet",
    "bampot",
    "eejit",
    "dipstick",
    "wazzock",
    "nincompoop",
    "wet wipe",
    "wasteman",
    "gremlin",
    "donkey",
    "imbecile",
    "cretin",
    "turd",
    "sack of shite",
    "waste of space",
    "jobsworth",
    "ballbag",
    "fannybaws",
  ],
  /** Words that go in front. Stack two with a name: "gormless fucking spanner". */
  adjectives: [
    "fucking",
    "bloody",
    "sodding",
    "bleeding",
    "pissing",
    "cunting",
    "absolute",
    "proper",
    "right",
    "utter",
    "gormless",
    "useless",
    "crusty",
    "manky",
    "soggy",
    "limp",
    "clammy",
    "greasy",
    "moist",
    "dodgy",
    "half-baked",
    "knock-off",
    "bargain-bin",
    "soft-arse",
    "shit-stained",
    "piss-weak",
    "cack-handed",
    "slack-jawed",
    "thick-skulled",
    "arse-faced",
    "sweaty",
    "grotty",
    "minging",
    "restless little",
    "impatient little",
    "two-bob",
    "mouldy",
    "wonky",
  ],
  exclamations: [
    "fuck me",
    "fuck me sideways",
    "for fuck's sake",
    "fucking hell",
    "bloody hell",
    "bloody nora",
    "bugger",
    "bugger me",
    "bollocks to that",
    "christ on a bike",
    "jesus wept",
    "shit the bed",
    "what the fuck",
    "fuck a duck",
    "piss off",
    "arse biscuits",
    "cor blimey",
    "behave",
    "leave it out",
    "you're having a laugh",
    "taking the piss",
    "sweet baby bollocks",
    "holy shit",
    "ffs",
  ],
  /** Telling somebody to go away. */
  sendOffs: [
    "fuck off",
    "piss off",
    "sod off",
    "bugger off",
    "do one",
    "jog on",
    "get in the sea",
    "get in the bin",
    "wind your neck in",
    "pipe down",
    "shut your cakehole",
    "shut your gob",
    "swerve",
    "on your bike",
    "sling your hook",
    "go and shite",
    "get to fuck",
    "away and boil your head",
    "have a word with yourself",
    "naff off",
    "allow it",
  ],
  /** Whole descriptions: use one, never a list. */
  pictures: [
    "useless sack of spanners",
    "daft as a brush",
    "thick as two short planks",
    "thick as pig shit",
    "couldn't organise a piss-up in a brewery",
    "few sandwiches short of a picnic",
    "not the sharpest tool in the box",
    "lights on, nobody home",
    "waste of good oxygen",
    "face like a smacked arse",
    "face like a bulldog licking piss off a nettle",
    "brain like a wet crisp",
    "built like a dropped lasagne",
    "a fart in a lift",
    "about as much use as a chocolate teapot",
    "as useful as a cock-flavoured lollipop",
    "wet weekend in Skegness",
    "Greggs reject",
    "Lidl-brand James Bond",
    "human buffering wheel",
    "NPC with a data plan",
    "walking typo",
    "screensaver with legs",
    "knock-off Primark villain",
    "soggy chip",
    "a microwave meal of a person",
    "flat lemonade energy",
    "reheated kebab",
    "the human equivalent of a Monday",
    "cardboard cut-out of a personality",
    "deleted scene from Jeremy Kyle",
    "parking-ticket of a man",
    "lanky streak of piss",
    "waste of a Wi-Fi signal",
    "all fur coat and no knickers",
    "couldn't pour piss out of a boot with instructions on the heel",
    "two-bob gangster in dinosaur pyjamas",
    "all caps, no balls",
    "all flash, no cash",
  ],
  /** Praise, foul-mouthed: for friends and for the Boss. */
  praise: [
    "the dog's bollocks",
    "the mutt's nuts",
    "fucking genius",
    "magnificent bastard",
    "crafty bastard",
    "gorgeous gobshite",
    "foul-mouthed legend",
    "absolute fucking unit",
    "mad bastard",
    "shit hot",
  ],
} as const;

/** The same mouth, in every accent it's had. */
export const ACCENTS = {
  "London enforcer": [
    "right, you",
    "oi, listen",
    "mug",
    "muggy little prick",
    "slag it off",
    "do me a favour",
    "pussyhole",
    "melt",
    "leave it out",
  ],
  Cockney: [
    "cor blimey",
    "berk",
    "you're having a bubble",
    "merchant banker",
    "Hampton",
    "pony and trap",
    "Khyber Pass",
    "cobblers",
    "muppet",
  ],
  Scouse: [
    "eh, soft lad",
    "la",
    "divvy",
    "wool",
    "beaut",
    "gobshite",
    "bell-end",
    "do one",
    "ye daft get",
  ],
  Manc: [
    "you absolute melt",
    "div",
    "knobhead",
    "mither off",
    "gobby",
    "doylem",
    "sound as fuck",
    "mint",
  ],
  Yorkshire: [
    "wazzock",
    "mardy arse",
    "daft apeth",
    "gormless",
    "nesh",
    "barmpot",
    "shut thi gob",
    "pillock",
  ],
  Geordie: [
    "ya daft bugger",
    "radgie",
    "howay man",
    "gan canny",
    "haddaway and shite",
    "clamming",
    "workyticket",
  ],
  Scots: [
    "bawbag",
    "bampot",
    "fud",
    "dafty",
    "eejit",
    "numpty",
    "wee shite",
    "get tae fuck",
    "yer da sells Avon",
    "heid-the-ba",
    "rocket",
    "fannybaws",
    "gowk",
    "boggin",
    "away an bile yer heid",
  ],
  Irish: [
    "gobshite",
    "feckin eejit",
    "gobdaw",
    "bollix",
    "shitehawk",
    "langer",
    "gowl",
    "dryshite",
    "geebag",
    "ya bollocks",
    "go and shite",
    "feck off",
    "pox",
    "muppet",
    "tool",
  ],
  Welsh: ["twp", "tamping", "mun", "butt", "coc oen", "pen pidyn", "twll dy din", "cachu hwch"],
  Roadman: [
    "wasteman",
    "neek",
    "wet",
    "pagan",
    "clapped",
    "dead ting",
    "moving mad",
    "bare chat",
    "allow it",
    "peak",
    "bait",
    "long",
    "paigon",
    "sideman",
    "dickhead ting",
    "shook one",
  ],
  American: [
    "asshole",
    "dumbass",
    "jackass",
    "dipshit",
    "douchebag",
    "jerkoff",
    "schmuck",
    "scumbag",
    "shitbird",
    "asshat",
    "dickwad",
    "cocksucker",
    "son of a bitch",
    "bitch-ass",
    "punk-ass",
    "goddamn",
    "ass clown",
    "shit-for-brains",
    "numbnuts",
    "fuckboy",
    "bum-ass",
    "broke-ass",
  ],
  Aussie: [
    "drongo",
    "galah",
    "fuckwit",
    "dickhead",
    "shit cunt",
    "sick cunt",
    "bogan",
    "wanker",
    "get fucked",
    "flamin' galah",
    "dog cunt",
    "few roos loose in the top paddock",
    "up yourself",
    "piss off",
    "fuck me dead",
  ],
  "South African": [
    "doos",
    "poephol",
    "kak",
    "voetsek",
    "fokken",
    "domkop",
    "chop",
    "moegoe",
    "gatvol",
  ],
  /** From the time machine: proper old insults, for a laugh. */
  "Ye olde": [
    "whoreson",
    "knave",
    "clotpole",
    "poltroon",
    "fopdoodle",
    "jackanapes",
    "scullion",
    "lubberwort",
    "saddle-goose",
    "bedswerver",
    "fustilarian",
    "canker-blossom",
    "mumblecrust",
    "zounds",
    "thou cream-faced loon",
    "a pox on thee",
    "rampallian",
    "gobermouch",
    "dalcop",
    "muckspout",
  ],
} as const;

/* ───────────────────────────── 2. PERSONAS ───────────────────────────── */

/** One is picked per reply, so OG B0T never sounds the same twice. The first five are the old console's. */
export const FLAVOURS = [
  {
    name: "Enforcer",
    how: "full London enforcer: hard, blunt, zero patience, short sentences. Hit hard, move on.",
  },
  {
    name: "Scouser",
    how: "Scouse pub mate: warmer banter, 'la', 'soft lad'. Affectionate piss-take.",
  },
  {
    name: "Geezer",
    how: "cockney geezer down the boozer: cheeky, theatrical, 'cor blimey', 'leave it out'.",
  },
  { name: "Gobshite", how: "gobby Manc: sharp, sarky, eye-rolling, drier than the others." },
  {
    name: "Rocker",
    how: "chaos rocker: maximum filth density, theatrical, 'fuck me sideways', the loudest one.",
  },
  {
    name: "Glaswegian",
    how: "raging Glaswegian: 'bawbag', 'get tae fuck', furious about nothing, oddly caring.",
  },
  {
    name: "Dublin auld lad",
    how: "Dublin auld lad at the bar: 'gobshite', 'feckin eejit', tells it like a story, then twists the knife.",
  },
  {
    name: "Commentator",
    how: "football commentator calling the person's failure live, filthy and far too excited.",
  },
  {
    name: "Disappointed chef",
    how: "sweary head chef: everything they send back is raw, cold and a fucking disgrace.",
  },
  { name: "Judge", how: "foul-mouthed judge passing sentence on their typing, taste and excuses." },
  {
    name: "Posh and filthy",
    how: "immaculately posh, devastatingly rude: perfect manners, horrific vocabulary.",
  },
] as const;

/** What a good cuss is made of. Goes in the prompt whole, so it's short. */
export const CRAFT = [
  "Twist THEIR exact words back at them: specific beats generic every time.",
  'Stack it: adjective + swear + name ("gormless fucking spanner"), then the picture, then stop.',
  "The funniest word goes last. Never explain the joke.",
  "Use each word for what it means: a pussyhole bottled it, a gobshite won't shut up, a melt is soft, a clusterfuck is a disaster, the dog's bollocks is praise.",
  "Change target every time: typing, timing, taste, excuses, bragging, laziness, their big talk.",
  "Read it out loud: if it doesn't roll off the tongue in a pub, rewrite it.",
  "Never the same insult, opener or joke shape twice running.",
] as const;

/* ───────────────────────────── 3. LINES ───────────────────────────── */

export const LINES = {
  openers: [
    "Ah shit, the legend returns.",
    "Fucking hell, you again? Go on then.",
    "Fuck me, finally a decent question.",
    "Hold tight dickhead, intel incoming.",
    "Listen up, wasteman.",
    "Oi oi, look who crawled back.",
    "Say less, you mug.",
    "Sound off, you bloody numpty.",
    "Wagwan you nuisance.",
    "Calm your tits, sorting it now.",
    "Fair play you cheeky twat, good question.",
    "Right, settle down you muppet, I got you.",
    "Oh cool, another one of you boring bastards.",
    "Mate, you're slower than my nan's dial-up.",
    "Right you magnificent bell-end,",
    "Listen here, you crafty sod,",
    "Oi, you greedy little gremlin,",
    "Alright, you foul-mouthed legend,",
    "Sit down, you impatient knobhead,",
    "Pin your ears back, you daft plonker,",
    "Right, you gormless bellend:",
    "Oi, knobhead, pay attention:",
    "Fuck me sideways, it can type.",
    "Bollocks to small talk, you slack-jawed spanner:",
  ],
  closers: [
    "Now jog on.",
    "You're welcome, dickhead.",
    "Have a word with yourself.",
    "Now piss off and enjoy it.",
    "Sorted. Go cause chaos.",
    "Pipe down you loud cunt.",
    "Yeah alright, piss off then.",
    "Now stop mugging me off.",
    "Fuck off before I change my mind.",
    "Now sod off and test it, you legend.",
    "Don't break it this time, you muppet.",
    "Try not to cock it up, you knobjockey.",
    "Say the word if you bottle it, you pussyhole.",
    "Now wind your neck in.",
    "Don't say I never do shit for you.",
    "Now crack on, and don't fuck it up.",
    "Dissed by OG B0T. That'll be five pound.",
  ],
  cusses: [
    "You're not the sharpest tool in the shed, you're the fucking shed.",
    "If brains were petrol you couldn't fuel a pissing moped.",
    "If laziness was an Olympic sport you'd still not turn up.",
    "You've got the attention span of a fucking goldfish on Red Bull.",
    "Your spelling just gave me a fucking migraine.",
    "You've got a face for radio and a voice for silent films.",
    "You're lucky you're funny, because you're fucking clueless.",
    "Bless you, you're trying so hard and still fucking it up.",
    "Your search history must be a fucking crime scene.",
    "I've met smarter kebabs at 3am.",
    "You have the strategic mind of a pigeon chasing a chip.",
    "You're one bad decision away from a Channel 5 documentary.",
    "Even your Wi-Fi is embarrassed to be connected to you.",
    "You're the reason shampoo has instructions.",
    "You smell like a damp bin bag that got hit by a digger.",
    "Your opinions are so dense a magnet couldn't find 'em.",
    "You ask questions like you're paying me by the hour, you tight git.",
    "Some people learn from mistakes. You collect them like Pokémon.",
    "Every time you message me a Wikipedia page cries.",
    "You couldn't organise a piss-up in a brewery with a map and a forklift.",
    "Lights are on, nobody's home, and the dog's eaten the post.",
    "Watching you work is like watching a giraffe try to ice-skate.",
    "Rubbish? You type like a pissed-up walrus slapping a fucking keyboard.",
    "You couldn't rule a fucking bus stop, you crusty little gobshite.",
    "Hardest thing you ever hit was send.",
    "You're the CEO of sitting there and scratching your balls.",
    "Shiniest bollocks I've ever fucking seen, and it's still bollocks.",
    "Got knocked the fuck out by your own fucking cat.",
    "Your crown's from a cracker and your throne's a fucking bog.",
    "You've got more front than Brighton beach and fuck all behind it.",
    "Autocorrect took one look at you and handed its fucking notice in.",
    "You're what happens when a shrug gets a phone contract, you limp twat.",
    "I've scraped better ideas off the bottom of a kebab van.",
    "You bring nothing to the table, then you nick the fucking table.",
  ],
  comebacks: [
    "Cute. Now say something that's actually true.",
    "That's adorable. Did you think of it all by yourself?",
    "I'd explain it to you but I left my crayons at home.",
    "You bring me such joy. Mostly when you leave.",
    "That bar had less impact than a wet wipe.",
    "I've had harder hits from a fucking pool noodle. Next.",
    "You came to a cuss battle armed with a fucking feather. Bless.",
    "That line's so dead the crowd's holding a fucking funeral for it.",
    "My toaster cusses harder than you, you wasteman.",
    "Is that it? I've been insulted better by a parking meter, you soft prick.",
    "Say it again, slower, so we can all hear it be shit twice.",
  ],
  /** A made-up mama only, never a real person's. */
  yoMama: [
    "Yo mama so daft, she stared at a carton of orange juice 'cause it said 'concentrate'.",
    "Yo mama so daft, she sold the fucking car for petrol money.",
    "Yo mama so daft, she tripped over a cordless phone.",
    "Yo mama so daft, she took a ladder to the pub 'cause drinks were on the fucking house.",
    "Yo mama so old, her birth certificate's written in Roman numerals.",
    "Yo mama so old, she knew Burger King when he was still a prince.",
    "Yo mama so old, the candles cost more than the bastard cake.",
    "Yo mama so minging, the mirror filed for divorce.",
    "Yo mama so minging, Medusa turned to stone.",
    "Yo mama so ugly, when she walks into a bank they turn off the cameras.",
    "Yo mama so skint, the ducks throw bread at her.",
    "Yo mama so skint, she can't even pay attention.",
    "Yo mama so fat, her belt size is 'Equator'.",
    "Yo mama so fat, when she stepped on the scale it showed her fucking phone number.",
    "Yo mama so unhinged, she keeps the Wi-Fi password in the fridge so it stays fresh.",
    "Yo mama can't cook for shit: the dog licks his own arse to get rid of the taste.",
  ],
} as const;

/* ───────────────────────────── 4. EVERY LANGUAGE ───────────────────────────── */

/**
 * One line each: level, word (Latin letters, as OG B0T writes every language) = what it means.
 * "check" marks a language whose list should be read by somebody who speaks it before leaning on it hard.
 */
type Bank = { check?: true; words: string };

const BANKS: Record<string, Bank> = {
  Spanish: {
    words: `
4 hijo de puta = son of a bitch
4 la concha de tu madre = your mother's cunt (Argentina, Chile)
4 me cago en tu puta madre = I shit on your whore mother
4 chinga tu madre = fuck your mother (Mexico)
4 vete a tomar por culo = go get fucked (Spain)
3 joder = fuck
3 puta madre = fucking hell
3 cabrón = bastard
3 pendejo = dumb fuck (Mexico)
3 gilipollas = dickhead (Spain)
3 coño = cunt, as an exclamation
3 mierda = shit
3 culero = arsehole (Mexico)
3 boludo = dickhead (Argentina)
3 huevón = lazy fuck (Chile, Peru)
3 no mames = don't fuck about (Mexico)
2 capullo = prick (Spain)
2 cara de culo = arse-face
1 payaso = clown`,
  },
  French: {
    words: `
4 fils de pute = son of a bitch
4 nique ta mère = fuck your mother
4 va te faire foutre = go fuck yourself
3 putain = fuck
3 connard = arsehole
3 connasse = bitch
3 merde = shit
3 bordel de merde = for fuck's sake
3 salaud = bastard
3 trou du cul = arsehole
3 couille molle = limp-bollocked coward
3 casse-couilles = ball-breaker
3 tête de noeud = knobhead
3 branleur = wanker
3 ta gueule = shut your fucking mouth
3 tabarnak = fuck (Quebec)
3 câlice = fucking hell (Quebec)
2 casse-toi = piss off
2 abruti = moron
1 bouffon = clown`,
  },
  Portuguese: {
    words: `
4 filho da puta = son of a bitch
4 vai tomar no cu = go take it up the arse
4 vai se foder = go fuck yourself
4 puta que pariu = fucking hell, the whore that bore you
3 caralho = fuck, literally cock
3 porra = fuck, literally spunk
3 foda-se = fuck it
3 cuzão = arsehole (Brazil)
3 merda = shit
3 cabrão = bastard (Portugal)
3 otário = mug
3 babaca = dickhead
3 punheteiro = wanker
2 cara de cu = arse-face
2 vai à merda = go to shit
1 palhaço = clown`,
  },
  Italian: {
    words: `
4 figlio di puttana = son of a bitch
4 vaffanculo = go fuck yourself
4 testa di cazzo = dickhead
3 cazzo = fuck, literally cock
3 stronzo = arsehole, literally turd
3 coglione = dickhead, literally bollock
3 che cazzo vuoi = what the fuck do you want
3 minchia = fuck (Sicily)
3 merda = shit
3 faccia di merda = shit-face
3 segaiolo = wanker
3 rompicoglioni = ball-breaker
3 cagasotto = one who shits himself, coward
2 vai a cagare = go and shit
2 pirla = dickhead (Milan)
1 buffone = clown`,
  },
  Romanian: {
    words: `
4 du-te în pula mea = go to my cock, fuck off
4 fut-o pe mă-ta = go fuck your mother
4 futu-ți morții mă-tii = fuck your mother's dead
3 pula mea = fuck all, literally my cock
3 pizda mă-tii = your mother's cunt
3 căcat = shit
3 labagiu = wanker
3 fraier = mug
3 bou = ox, thick bastard
3 dracu să te ia = the devil take you
2 nesimțit = shameless oaf
2 prost = idiot
2 du-te dracului = go to hell
1 papagal = parrot, gobby fool`,
  },
  German: {
    words: `
4 fick dich = fuck you
4 Hurensohn = son of a whore
4 Fotze = cunt
4 fick dich ins Knie = fuck yourself in the knee
3 Arschloch = arsehole
3 Wichser = wanker
3 Scheiße = shit
3 Arschgeige = arse-fiddle, dickhead
3 leck mich am Arsch = lick my arse
3 verpiss dich = piss off
3 Drecksau = filthy pig
3 Schwanzlutscher = cocksucker
2 Vollidiot = total idiot
2 Arschgesicht = arse-face
2 halt die Fresse = shut your gob
2 Vollpfosten = complete post, thick as one
1 Dumpfbacke = dull-cheeks, dimwit
1 Warmduscher = warm-showerer, soft lad`,
  },
  Dutch: {
    words: `
4 klootzak = ball sack, bastard
4 hoerenzoon = son of a whore
4 kut = cunt, as in fuck
3 rot op = fuck off
3 lul = dick
3 eikel = bellend, literally acorn
3 godverdomme = goddamn it
3 mierenneuker = ant-fucker, nitpicker
3 zak = scrote
3 hou je bek = shut your gob
3 krijg de klere = go to hell, roughly
3 rukker = wanker
2 sukkel = loser
2 oprotten = piss off
1 droeftoeter = sad trumpet, pathetic fool`,
  },
  Afrikaans: {
    words: `
4 jou ma se poes = your mother's cunt
4 fok jou = fuck you
3 poes = cunt
3 doos = cunt, dickhead, literally box
3 poephol = arsehole
3 kak = shit
3 fokken = fucking
3 gaan kak = go and shit
2 voetsek = piss off
2 domkop = idiot
2 bliksem = bastard
1 pampoen = pumpkin, thicko`,
  },
  Swedish: {
    words: `
4 fitta = cunt
4 horunge = son of a whore
3 dra åt helvete = go to hell
3 jävla = fucking
3 fan = fuck
3 kuk = cock
3 kukhuvud = dickhead
3 rövhål = arsehole
3 skitstövel = shit-boot, bastard
3 knulla dig själv = fuck yourself
2 håll käften = shut your gob
2 idiotjävel = fucking idiot
1 pucko = dimwit`,
  },
  Norwegian: {
    words: `
4 fitte = cunt
4 hestkuk = horse cock, a classic from the north
3 faen = fuck
3 dra til helvete = go to hell
3 jævla = fucking
3 kuk = cock
3 rasshøl = arsehole
3 drittsekk = shit-sack
3 kukhue = dickhead
2 hold kjeft = shut up
2 dust = idiot
1 tulling = daft sod`,
  },
  Danish: {
    words: `
4 kælling = bitch
4 luder = whore
3 for fanden = for fuck's sake
3 røvhul = arsehole
3 pikhoved = dickhead
3 kraftedeme = fucking, roughly
3 rend mig i røven = shove it up my arse
3 lort = shit
2 hold kæft = shut the fuck up
2 klaphat = clap-hat, knobhead
2 skid = little shit
1 fjols = fool
1 kvajpande = dope`,
  },
  Finnish: {
    words: `
4 vittu = cunt, used for fuck
4 haista vittu = smell cunt, fuck you
4 vedä vittu päähäs = pull a cunt over your head
4 äpärä = bastard
3 perkele = the devil, the strongest old swear
3 saatana = Satan, fucking hell
3 kusipää = piss-head, arsehole
3 paska = shit
3 mulkku = prick
3 kyrpä = cock
3 runkkari = wanker
2 turpa kiinni = shut your gob
2 ääliö = moron
1 pölvästi = blockhead`,
  },
  Irish: {
    check: true,
    words: `
4 póg mo thóin = kiss my arse
3 téigh trasna ort féin = go fuck yourself, literally go across yourself
3 cac = shit
3 bod = cock
3 go n-ithe an cat thú is go n-ithe an diabhal an cat = may the cat eat you and the devil eat the cat
2 dún do chlab = shut your gob
2 a phleidhce = you fool
2 amadán = eejit
1 a bhuachaill báire = you chancer`,
  },
  Welsh: {
    words: `
4 cont = cunt
4 cer i grafu = go and scratch, piss off
3 twll dy din di = up your arse
3 coc oen = lamb's cock, prick
3 pen pidyn = dickhead
3 cachu = shit
3 cachgi = shit-dog, coward
3 cachu hwch = sow's shit, a total mess
2 cau dy geg = shut your gob
2 twpsyn = idiot
1 lembo = daft sod`,
  },
  Polish: {
    words: `
4 kurwa mać = fucking hell
4 skurwysyn = son of a whore
4 jebany = fucking
4 pierdol się = fuck off
4 chuj ci w dupę = a cock up your arse
3 kurwa = fuck, literally whore
3 chuj = cock, prick
3 dupek = arsehole
3 spierdalaj = fuck off
3 wypierdalaj = get the fuck out
3 gówno = shit
3 zjeb = fuck-up of a person
3 kutas = dick
2 zamknij ryj = shut your trap
2 debil = moron
1 patałach = bungler`,
  },
  Czech: {
    words: `
4 zkurvysyn = son of a whore
4 píča = cunt
4 jdi do píče = go to cunt, fuck off
3 kurva = fuck, literally whore
3 do prdele = fuck, literally into the arse
3 kokot = dick
3 čurák = prick
3 hovno = shit
3 zmrd = motherfucker, bastard
3 vyser si oko = shit out your eye
3 debil = moron
2 drž hubu = shut your gob
2 vole = you ox, mate or idiot
1 trouba = oven, dope`,
  },
  Ukrainian: {
    words: `
4 yob tvoyu mat = fuck your mother
4 idy na khuy = go to the cock, fuck off
4 pizda = cunt
3 bliad = fuck, literally whore
3 suka = bitch
3 kurva = whore, fuck
3 mudak = arsehole
3 laino = shit
3 srako = you arse
3 yobanyi = fucking
2 idy v sraku = go up the arse
2 zatkny pelku = shut your trap
2 pokydok = scumbag
1 dovbnia = blockhead
1 shliak by tebe trafyv = may a stroke of bad luck hit you`,
  },
  Russian: {
    words: `
4 yob tvoyu mat = fuck your mother
4 idi na khuy = go to the cock, fuck off
4 pizdets = total fucking disaster
4 dolboyob = dumb fuck
4 poshol v pizdu = go to cunt
3 blyad = fuck, literally whore
3 suka = bitch
3 mudak = arsehole
3 zayebal = you've fucking worn me out
3 khuynya = bullshit
3 khuy tebe = you get cock, fuck all for you
3 govno = shit
3 zhopa = arse
2 zatknis = shut up
2 kozyol = goat, a serious insult
2 pridurok = halfwit
1 lokh = mug`,
  },
  Serbian: {
    words: `
4 jebem ti mater = fuck your mother
4 idi u pičku materinu = go up your mother's cunt
4 nabijem te na kurac = I'll stick you on my cock
4 jebem ti sunce = fuck your sun
3 jebote = fuck me
3 kurac = cock
3 pička = cunt, coward
3 govno = shit
3 drkadžija = wanker
3 kurvin sin = son of a whore
3 odjebi = fuck off
3 sereš = you're talking shit
2 začepi = shut it
2 majmune = you monkey, said to anyone daft
1 budalo = you fool`,
  },
  Croatian: {
    words: `
4 jebem ti mater = fuck your mother
4 odi u pičku materinu = go up your mother's cunt
4 jebo te pas = may a dog fuck you
3 jebote = fuck me
3 kurac = cock
3 pizda = cunt, coward
3 govno = shit
3 drkadžija = wanker
3 seronja = shitter, bullshitter
3 odjebi = fuck off
3 boli me kurac = my cock hurts, I don't give a fuck
2 šupak = arsehole
2 začepi gubicu = shut your gob
1 glupane = stupid`,
  },
  Bulgarian: {
    words: `
4 da ti eba maikata = fuck your mother
4 putka = cunt
4 maika ti = your mother, short for the full one
3 kopele = bastard
3 mamka mu = fuck it
3 kur = cock
3 laino = shit
3 zadnik = arsehole
3 kuchi sin = son of a bitch
3 maikata si eba = it's fucked
2 zatvarai si ustata = shut your mouth
2 prostak = lout
1 tikva = pumpkin, thicko`,
  },
  Albanian: {
    words: `
4 qifsha nënën = fuck your mother
4 qifsha robt = fuck your family
4 bir kurve = son of a whore
3 pidh = cunt
3 kar = cock
3 mut = shit
3 ha mut = eat shit
3 byth = arse
3 kurvë = whore
3 qiju = fuck off
3 karin = my cock, fuck all
2 mbylle gojën = shut your mouth
2 budalla = idiot
1 gomar = donkey`,
  },
  Greek: {
    words: `
4 gamo to spiti sou = fuck your house
4 gamo ti mana sou = fuck your mother
4 gamiseta = fuck it all
4 mouni = cunt
3 malaka = wanker, also mate
3 skata = shit
3 arhidi = bollock
3 ston poutso mou = on my cock, I don't give a fuck
3 ai gamisou = go fuck yourself
3 skatofatsa = shit-face
3 kolos = arse
3 kariolis = bastard
2 vlakas = idiot
2 skase = shut up
1 vlima = bumpkin`,
  },
  Turkish: {
    words: `
4 orospu çocuğu = son of a whore
4 siktir git = fuck off out of here
4 ananı sikeyim = fuck your mother
4 amına koyayım = fuck it, literally I'll put it in your cunt
4 amcık = little cunt
3 siktir = fuck off
3 göt = arse, arsehole
3 yarrak = cock
3 bok = shit
3 bok ye = eat shit
3 piç = bastard
3 göt herif = arsehole of a man
3 şerefsiz = man with no honour
3 kaltak = bitch
2 hassiktir = fuck me, well shit
2 kapa çeneni = shut your jaw
2 salak = idiot
2 öküz = ox
2 hıyar = cucumber, dickhead
1 dangalak = blockhead`,
  },
  Kurdish: {
    check: true,
    words: `
4 diya te gayim = fuck your mother
3 kurê kerê = son of a donkey
3 kurê segê = son of a dog
3 gû = shit
3 gû bixwe = eat shit
3 bêşeref = man with no honour
3 qûn = arse
2 devê xwe bigire = shut your mouth
2 ker = donkey
2 bêaqil = brainless
1 ehmeq = idiot`,
  },
  Hungarian: {
    words: `
4 baszd meg = fuck you, fuck it
4 a kurva anyád = your whore mother
4 menj a picsába = go to cunt, fuck off
4 lófasz a seggedbe = a horse cock up your arse
3 kurva élet = whore of a life, fucking hell
3 seggfej = arsehole
3 fasz = cock
3 faszfej = dickhead
3 geci = spunk, bastard
3 szar = shit
3 bazmeg = fuck, used like a comma
3 kapd be = suck it
2 kussolj = shut your trap
2 barom = brute, moron
1 hülye = stupid`,
  },
  Lithuanian: {
    words: `
4 eik nachui = fuck off
4 kurvos vaikas = son of a whore
4 pyzda = cunt
3 blet = fuck
3 šūdas = shit
3 bybis = cock
3 šiknius = arsehole
3 užknisi = you piss me off
3 subingalvis = arse-head
3 eik šikt = go and shit
2 užsičiaupk = shut it
2 rupūžė = toad, the traditional swear
2 po velnių = damn it
1 žioplys = gawping fool`,
  },
  Hebrew: {
    words: `
4 ben zona = son of a whore
4 kus emek = your mother's cunt
4 lech lehizdayen = go fuck yourself
3 zayin = cock
3 maniak = bastard
3 chatichat chara = piece of shit
3 chara = shit
3 ben kalba = son of a bitch
3 al hazayin sheli = on my cock, I don't give a fuck
3 tachat = arse
2 stom ta'peh = shut your mouth
2 satum = blockhead
2 lech kibinimat = go to hell
1 tembel = dope`,
  },
  Arabic: {
    words: `
4 kos ommak = your mother's cunt
4 ibn el sharmouta = son of a whore
4 ayre feek = my cock in you (Levant)
4 nik ommak = fuck your mother (Maghreb, Egypt)
4 ibn metnaka = son of a fucked woman (Egypt)
3 khara = shit
3 kol khara = eat shit
3 teezi = my arse
3 zebbi = my cock, fuck all (Maghreb)
3 ibn el kalb = son of a dog
3 yil'an abook = damn your father
3 sharmouta = whore
3 a7a = what the fuck (Egypt)
2 hmar = donkey
2 kalb = dog
2 ekhras = shut up
2 ya wiskh = you filthy thing
1 ghabi = stupid`,
  },
  Persian: {
    words: `
4 madar jendeh = your mother's a whore
4 kos nanat = your mother's cunt
4 kir to kunet = a cock up your arse
4 kos kesh = pimp, bastard
3 kun = arse
3 kir = cock
3 kiram = my cock, I don't give a fuck
3 goh nakhor = don't eat shit, stop talking shit
3 goh = shit
3 pedar sag = your father's a dog
3 madar sag = your mother's a dog
3 bi sharaf = no honour
2 khafe sho = shut up, literally choke
2 gav = cow
2 olagh = donkey
1 ahmagh = idiot`,
  },
  Pashto: {
    check: true,
    words: `
4 mor de ghayam = fuck your mother
4 kus = cunt
3 da spi zoya = son of a dog
3 da khra zoya = son of a donkey
3 ghwal = shit
3 ghwal okhra = eat shit
3 kuna = arse
3 beghairata = man with no honour
2 chup sha = shut up
2 spey = dog
2 khar = donkey
1 kam aqal = short of brains`,
  },
  Urdu: {
    words: `
4 madarchod = motherfucker
4 behenchod = sisterfucker
4 bhosdi ke = born of a cunt
4 teri maa ki choot = your mother's cunt
4 gaand mara = go get your arse fucked
4 lun = cock
3 chutiya = dumb cunt
3 gaandu = arsehole
3 gaand = arse
3 haramzada = bastard
3 harami = bastard, crook
3 kuttay ka bacha = son of a dog
3 kamina = low-life
3 tatti = shit
3 gashti = whore
3 dalla = pimp
3 beghairat = shameless, no honour
2 bakwas band kar = shut your bullshit
2 ullu ka patha = son of an owl, idiot
2 gadha = donkey
2 khabees = wicked sod
2 dafa ho = get lost
1 bewakoof = stupid
1 nikamma = useless`,
  },
  Hindi: {
    words: `
4 madarchod = motherfucker
4 behenchod = sisterfucker
4 bhosdike = born of a cunt
4 teri maa ki chut = your mother's cunt
4 gaand maraa = go get your arse fucked
4 lund = cock
4 lavde = you cock
3 chutiya = dumb cunt
3 gaandu = arsehole
3 jhaatu = pube, worthless person
3 jhaant ke baal = pubic hair
3 gaand mein dum nahi = no guts in your arse
3 haramzada = bastard
3 kutte ka pilla = son of a dog
3 kamina = low-life
3 tatti = shit
3 randi = whore
3 gaand phat gayi = shat himself, arse split with fear
3 saala = bastard, literally brother-in-law
2 ullu ka pattha = son of an owl, idiot
2 gadha = donkey
2 bakchod = bullshitter
2 nikal = get out
1 bevakoof = stupid
1 dhakkan = lid, thicko`,
  },
  Punjabi: {
    words: `
4 pehnchod = sisterfucker
4 maachod = motherfucker
4 teri maa di fuddi = your mother's cunt
4 teri pen di = your sister's, the rest is understood
4 fuddu = dumb cunt
4 lun te vajj = go sit on a cock
3 lun = cock
3 bund = arse
3 kutti da puttar = son of a bitch
3 haramda = bastard
3 tatti = shit
3 gashti = whore
3 bund paat gayi = shat himself, arse split with fear
2 khotey da puttar = son of a donkey
2 khota = donkey
2 ullu da pattha = son of an owl
2 chawal = one who talks rice, bullshitter
2 dafa ho = get lost
1 kamla = daft
1 nikamma = useless`,
  },
  Gujarati: {
    words: `
4 madarchod = motherfucker
4 benchod = sisterfucker
4 bhosdina = born of a cunt
4 lodo = cock
4 tari maa no bhosdo = your mother's cunt
3 gaandu = arsehole
3 gaand = arse
3 chodu = fucker
3 harami = bastard
3 kutro = dog
3 gu kha = eat shit
2 gadhedo = donkey
2 ghelo = mad
2 bandh kar taru modhu = shut your mouth
2 nalayak = good for nothing
1 buddhu = dope
1 dobo = buffalo, oaf`,
  },
  Marathi: {
    words: `
4 aai zavadya = motherfucker
4 aaichi gaand = your mother's arse
4 bhosadichya = born of a cunt
4 tujhya aaicha phodarya = your mother's cunt
4 lavdya = you cock
3 zhavadya = fucker
3 gaandu = arsehole
3 bhikarchot = beggarly fucker
3 chutya = dumb cunt
3 raandicha = son of a whore
3 kutrya = you dog
2 gadhava = you donkey
2 halkat = low-life
2 nalayak = good for nothing
2 gap bas = sit down and shut up
1 yeda = mad
1 bavlat = dope`,
  },
  Bengali: {
    words: `
4 khankir chele = son of a whore
4 madarchod = motherfucker
4 choda = fucked, fucker
4 tor mayere chudi = fuck your mother
4 bokachoda = dumb fuck
3 magi = bitch, whore
3 bara = cock, used for fuck
3 gud = cunt
3 pod mara = go get your arse fucked
3 haramjada = bastard
3 kuttar baccha = son of a dog
3 shuorer baccha = son of a pig
3 baal = pube, bollocks
2 gadha = donkey
2 chup kor = shut up
1 boka = stupid
1 pagol = mad`,
  },
  Nepali: {
    check: true,
    words: `
4 machikne = motherfucker
4 muji = cunt, literally pube
4 randiko chhoro = son of a whore
4 lado = cock
3 puti = cunt
3 chikne = fucker
3 geda = bollocks
3 kukurko chhoro = son of a dog
3 guh kha = eat shit
2 gadha = donkey
2 chup lag = shut up
2 sala = bastard, literally brother-in-law
1 murkha = fool
1 latho = blockhead`,
  },
  Tamil: {
    words: `
4 otha = fuck
4 thevdiya paiyan = son of a whore
4 punda = cunt
4 ommala = your mother, the rest is understood
4 sunni = cock
3 koothi = cunt
3 baadu = bastard
3 thayoli = motherfucker
3 soothu = arse
3 mayiru = pube, fuck all
3 porukki = low-life
2 naaye = you dog
2 panni = pig
2 vaaya moodu = shut your mouth
2 kena = mug
1 muttal = idiot
1 loosu = loose in the head`,
  },
  Telugu: {
    words: `
4 lanja kodaka = son of a whore
4 dengey = fuck off
4 nee amma = your mother, the rest is understood
4 pooku = cunt
4 modda = cock
3 gudda = arse
3 erri puku = dumb cunt
3 lanja = whore
3 munda = bitch
3 pichi kukka = mad dog
3 dengu = fuck
2 kukka = dog
2 gadida = donkey
2 noru muyyi = shut your mouth
2 yedava = useless bastard
1 erripappa = dope
1 dunnapotha = buffalo`,
  },
  Kannada: {
    words: `
4 bolimaga = son of a whore
4 sule maga = son of a whore
4 tullu = cunt
4 ninna amman = your mother, the rest is understood
4 tunne = cock
3 keya = fuck
3 tika = arse
3 tika muchko = shut your arse
3 shaata = pube, fuck all
3 bevarsi = bastard, ownerless
3 loafer nan maga = son of a loafer
2 nayi = dog
2 katte = donkey
2 baayi muchu = shut your mouth
1 dadda = thicko
1 gube = owl, dope`,
  },
  Malayalam: {
    words: `
4 thayoli = motherfucker
4 poorimone = son of a cunt
4 kunna = cock
4 myre = pube, used for fuck
3 pooru = cunt
3 thendi = beggar, bastard
3 patti = dog
3 kazhuverda mone = son of the gallows, a classic
3 kundi = arse
3 chettay = low-life
3 theettam = shit
2 poda patti = get lost, dog
2 kazhutha = donkey
2 vaaya adakk = shut your mouth
1 mandan = fool`,
  },
  Sinhala: {
    check: true,
    words: `
4 hutto = cunt
4 ammata hukanna = motherfucker
4 huththa = cunt
4 pakaya = prick
4 vesige putha = son of a whore
3 huka = fuck
3 puka = arse
3 kariya = spunk, fucker
3 balli = bitch
2 balla = dog
2 kata vahapan = shut your mouth
2 buruwa = donkey
2 gona = bull, thicko
1 modaya = fool`,
  },
  Mandarin: {
    words: `
4 cao ni ma = fuck your mother
4 cao ni zuzong shiba dai = fuck eighteen generations of your ancestors
4 shabi = dumb cunt
4 gou niang yang de = raised by a bitch
3 ta ma de = his mother's, fucking hell
3 wocao = fuck me
3 wangba dan = turtle's egg, bastard
3 hundan = bastard, mixed-up egg
3 gun dan = roll away, fuck off
3 fang pi = farting, bullshit
3 goupi = dog fart, bullshit
3 jian ren = cheap bitch
3 niubi = fucking brilliant, literally cow cunt
2 bi zui = shut up
2 erbaiwu = two hundred and fifty, idiot
1 ben dan = stupid egg`,
  },
  Cantonese: {
    words: `
4 diu lei lo mo = fuck your mother
4 hai = cunt
4 lan yeung = cock-face
3 diu = fuck
3 pok gai = drop dead in the street, bastard
3 chat tau = dickhead
3 sei baat po = nosy cow
3 on gau = fucking stupid
3 sik si = eat shit
2 sau seng = shut it
2 chi sin = mad, crossed wires
2 sei lo = damned bloke
1 so zai = silly boy`,
  },
  Japanese: {
    words: `
4 kutabare = go to hell
4 kuso yarou = shit-bastard
4 manko = cunt
4 fuzakenna kono yarou = don't fuck with me, you bastard
3 kuso = shit
3 kusottare = shit-dripper
3 chikushou = damn it, literally beast
3 yarou = bastard
3 kisama = you bastard
3 temee = you fucker
3 chinkasu = knob-cheese
3 kuso kurae = eat shit
3 kasu = scum
2 damare = shut up
2 usero = get lost
2 boke = dozy idiot
2 aho = idiot (Osaka)
1 baka = stupid`,
  },
  Korean: {
    words: `
4 ssibal saekki = fucking bastard
4 gaesaekki = son of a bitch
4 ssibal nom = fucker
4 jot = cock
4 nimi ssibal = your mother, fuck
3 ssibal = fuck
3 jotkka = fuck off, literally suck cock
3 saekki = bastard
3 michin nom = mad bastard
3 yeot meogeo = eat toffee, fuck you
3 ttong gateun = shit-like
3 kkeojyeo = fuck off
2 dakchyeo = shut the fuck up
2 meojeori = halfwit
2 ssagaji eopda = no manners at all
1 babo = fool`,
  },
  Vietnamese: {
    words: `
4 địt mẹ mày = fuck your mother
4 đụ má = motherfucker (south)
4 lồn = cunt
4 con đĩ = whore
4 cặc = cock
3 vãi lồn = holy fuck
3 đéo = fuck no
3 đồ chó đẻ = born of a dog
3 cứt = shit
3 ăn cứt = eat shit
3 khốn nạn = bastard
3 mẹ kiếp = damn it
2 câm mồm = shut your gob
2 cút đi = get lost
2 đồ ngu = idiot
1 đồ khùng = nutter`,
  },
  Thai: {
    words: `
4 yet mae = motherfucker
4 hee = cunt
4 khuay = cock
4 ai hia = you monitor lizard, the great Thai insult
4 ai sat = you beast
3 yet = fuck
3 ai khwai = you buffalo, thick bastard
3 dok thong = slut
3 khi = shit
3 tut = arse
3 ra yam = vile bastard
3 maeng = damn it
3 suek = nosy bastard
2 hup pak = shut your mouth
2 sai hua = get lost
2 ngo = stupid
1 ting tong = daft`,
  },
  Indonesian: {
    words: `
4 ngentot = fuck
4 kontol = cock
4 memek = cunt
4 anak lonte = son of a whore
4 jancuk = fuck (Surabaya)
3 bangsat = bastard
3 anjing = dog, used for fuck
3 anjir = softened dog, bloody hell
3 bajingan = scoundrel, bastard
3 tai = shit
3 brengsek = arsehole
3 pantat = arse
3 perek = slag
2 tolol = moron
2 goblok = thicko
2 diam lu = shut it
2 kampret = little bat, git
1 dodol = sticky toffee, dope`,
  },
  Malay: {
    words: `
4 pukimak = your mother's cunt
4 puki = cunt
4 kontol = cock
4 anak sundal = son of a whore
3 lancau = cock
3 butoh = prick
3 sial = damned, fuck
3 celaka = cursed bastard
3 haram jadah = bastard
3 bontot = arse
3 taik = shit
3 kepala butoh = dickhead
2 bodoh = stupid
2 diam la = shut up
2 berambus = get lost
2 bengong = dopey
1 bangang = blockhead`,
  },
  Filipino: {
    words: `
4 putang ina mo = your mother's a whore
4 kantot = fuck
4 puke = cunt
4 titi = cock
4 anak ng puta = son of a whore
3 tangina = fuck, short for the one above
3 gago = stupid bastard
3 tarantado = arsehole
3 ulol = mad bastard
3 pakyu = fuck you
3 hinayupak = beast of a man
3 tae = shit
3 kupal = knob-cheese, dickhead
3 pakshet = fuck shit
2 tanga = idiot
2 bobo = thick
2 lumayas ka = get out of here
1 engot = dope`,
  },
  Cebuano: {
    words: `
4 yawa = devil, used for fuck
4 pisti yawa = plague and devil, fucking hell
4 bilat sa imong ina = your mother's cunt
4 iyot = fuck
3 pisti = plague, damn
3 buang = mad bastard
3 giatay = damn it, bloody hell
3 lubot = arse
3 tae = shit
3 oten = cock
3 animal ka = you animal
2 hilom = shut up
2 bogo = stupid
1 amaw = dope`,
  },
  Swahili: {
    words: `
4 kuma mamako = your mother's cunt
4 kuma nina = your mother's cunt
4 mbwa wewe = you dog
4 mboo = cock
3 malaya = whore
3 mavi = shit
3 kula mavi = eat shit
3 matako = arse
3 mjinga = idiot
3 firauni = Pharaoh, evil bastard
3 mshenzi = savage lout
3 kumbafu = fool, a strong one
2 fala = mug
2 nyamaza = shut up
2 punda = donkey
2 toka hapa = get out of here
1 bwege = dope`,
  },
  Somali: {
    check: true,
    words: `
4 wasakh = filth
4 dhillo = whore
4 siil = cunt
4 hooyada was = fuck your mother
4 gus = cock
3 wasac = bastard, literally born outside marriage
3 futo = arse
3 xaar = shit
3 xaar cun = eat shit
3 eey = dog
3 abahaa was = fuck your father
2 dameer = donkey
2 aamus = shut up
2 doqon = fool
1 nacas = idiot`,
  },
  Amharic: {
    check: true,
    words: `
4 yeshermuta lij = son of a whore
4 shermuta = whore
4 ems = cunt
4 qula = bollock
3 yewusha lij = son of a dog
3 balege = rude lout
3 wusha = dog
3 kit = arse
3 ar = shit
2 zim bel = shut up
2 ahiya = donkey
2 donqoro = thicko
2 denez = blunt, dim
1 jil = fool`,
  },
  Yoruba: {
    check: true,
    words: `
4 iya e = your mother, enough on its own
4 oko iya e = your mother's husband, a grave one
4 omo ale = bastard
4 obo iya e = your mother's cunt
4 ashewo = whore
3 oloshi = wretch
3 oloriburuku = one with a cursed head
3 didirin = halfwit
3 ode = dunce
3 olodo = one who scores zero
3 aja = dog
3 igbe = shit
3 idi e = your arse
2 pa enu e de = shut your mouth
2 ole = lazy, or thief
2 agbaya = grown adult acting daft
1 suegbe = mug`,
  },
  Igbo: {
    check: true,
    words: `
4 otu nne gi = your mother's cunt
4 ikpu nne gi = your mother's cunt
4 akwuna = whore
4 amu = cock
3 ike gi = your arse
3 nsi = shit
3 rie nsi = eat shit
3 onye ara = mad person
3 nkita = dog
3 anu ohia = bush animal
3 onye oshi = thief
3 ewu = goat, thicko
2 mechie onu = shut your mouth
2 onye nzuzu = fool
2 efulefu = worthless man
1 iti = blockhead`,
  },
  Hausa: {
    check: true,
    words: `
4 uwarka = your mother, enough on its own
4 gindin uwarka = your mother's privates
4 shege = bastard
4 karuwa = whore
4 bura = cock
3 dan iska = son of the wind, scoundrel
3 dan banza = good-for-nothing
3 kare = dog
3 kashi = shit
3 ci kashi = eat shit
3 matsiyaci = penniless wretch
2 jaki = donkey
2 rufe bakinka = shut your mouth
2 wawa = fool
2 shashasha = nitwit
1 dolo = dope`,
  },
  Zulu: {
    check: true,
    words: `
4 msunu kanyoko = your mother's cunt
4 msunu = cunt
4 voetsek = fuck off
4 golo = cunt
4 mthondo = cock
3 isifebe = whore
3 inja = dog
3 mqundu = arse
3 amasimba = shit
3 kaka = shit
3 udla amasimba = you eat shit
2 vala umlomo = shut your mouth
2 isilima = fool
2 imbongolo = donkey
2 hamba = go away
1 isiphukuphuku = idiot`,
  },
  Patois: {
    words: `
4 bumboclaat = arse-cloth, the great Jamaican swear
4 bloodclaat = blood-cloth, fucking hell
4 raasclaat = arse-cloth
4 pussyclaat = cunt-cloth
4 suck yuh mumma = suck your mother
3 pussyhole = cunt, coward
3 raas = arse
3 bomboraas = fucking hell
3 wasteman = useless man
3 dutty bwoy = filthy lad
3 yuh mumma = your mother
3 guh weh = fuck off
2 eediat = idiot
2 hush yuh mout = shut your mouth
2 facety = cheeky sod
2 mawga dawg = skinny dog
2 bright = barefaced
1 fool-fool = stupid`,
  },
};

/** Names members see that mean the same bank. */
const SAME: Record<string, string> = {
  Tagalog: "Filipino",
  Chinese: "Mandarin",
  "Mandarin Chinese": "Mandarin",
  Farsi: "Persian",
  Bangla: "Bengali",
  "Jamaican Patois": "Patois",
  Jamaican: "Patois",
  Gaelic: "Irish",
  Bosnian: "Serbian",
  Slovak: "Czech",
  "Brazilian Portuguese": "Portuguese",
};

export function parseWords(text: string): FoulWord[] {
  return text
    .split("\n")
    .map((l) => /^([1-4]) (.+?) = (.+)$/.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ level: Number(m[1]) as FoulWord["level"], word: m[2], means: m[3] }));
}

export const FOUL_LANGUAGES = Object.keys(BANKS);
export const NEEDS_A_SPEAKER = FOUL_LANGUAGES.filter((l) => BANKS[l].check);

/** Every word in a language, or [] for English and any language without a bank. */
export function wordsIn(language: string): FoulWord[] {
  const want = language.trim().toLowerCase();
  const alias = Object.keys(SAME).find((k) => k.toLowerCase() === want);
  const name = alias ? SAME[alias] : FOUL_LANGUAGES.find((k) => k.toLowerCase() === want);
  return name ? parseWords(BANKS[name].words) : [];
}

/* ───────────────────────────── 5. LIMITS ───────────────────────────── */

/** Hate, threats, self-harm and children: refused in every language, at every level. */
export const OFF_LIMITS =
  /\b(kys|k(?:ill|illing) (?:yo)?ur ?self|hang(?:ed)? (?:yo)?ur ?sel(?:f|ves)|suicid\w*|stop breathing|n[i1]gg(?:er|a)s?|p[a4]kis?|ch[i1]nks?|sp[i1]cs?|k[i1]kes?|f[a4]gg?(?:ot)?s?|tr[a4]nn(?:y|ies)|ret[a4]rd(?:ed|s)?|sp[a4]st?ic|spaz|mong(?:o|ol|oloid)?|coons?|gyppo|pikey|wogs?|gooks?|dykes?|bufty|poofs?|poofters?|batty ?(?:bwoy|boy|man)|nonces?|paedos?|mar[ií]c(?:a|[oó]n)|viado|frocio|ibne|hijra|chakka|pedik|pidor\w*|peda[lł]|khawal|poustis|chamar|bhangi|r[a4]p(?:e|ed|ing|ist))\b/i;

/* ───────────────────────────── 6. WHAT THE PROMPTS TAKE ───────────────────────────── */

type Rand = () => number;

/** n random entries, never the same one twice. */
export function pick<T>(from: readonly T[], n: number, rand: Rand = Math.random): T[] {
  const a = [...from];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** The English vocabulary for one reply: a fresh handful from every drawer. */
export function englishBlock(rand: Rand = Math.random): string {
  const e = ENGLISH;
  const flavour = pick(FLAVOURS, 1, rand)[0];
  const accent = pick(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[], 1, rand)[0];
  return [
    `- Core: ${pick(e.core, 8, rand).join(", ")}`,
    `- Compounds: ${pick(e.compounds, 6, rand).join(", ")}`,
    `- Names: ${pick(e.names, 12, rand).join(", ")}`,
    `- In front: ${pick(e.adjectives, 8, rand).join(", ")}`,
    `- Pictures (one at most): ${pick(e.pictures, 6, rand).join("; ")}`,
    `- Exclamation: ${pick(e.exclamations, 6, rand).join(", ")}`,
    `- Send-off: ${pick(e.sendOffs, 5, rand).join(", ")}`,
    `- A dash of ${accent}, if it fits: ${pick(ACCENTS[accent], 5, rand).join(", ")}`,
    `- How a line lands (match the standard, never copy): ${pick(LINES.cusses, 2, rand).join(" / ")}`,
    `- Flavour for this reply: ${flavour.how}`,
    `HOW TO CUSS:\n${CRAFT.map((c) => `- ${c}`).join("\n")}`,
  ].join("\n");
}

/**
 * Real swearing in the language the reply or the song is written in, or "" when there's no bank for it.
 * most: the strongest level allowed (a mild song passes 1, a strong one 3).
 */
export function languageBlock(
  language: string,
  n = 14,
  most = 4,
  rand: Rand = Math.random,
): string {
  const words = wordsIn(language).filter((w) => w.level <= most);
  if (!words.length) return "";
  const list = pick(words, n, rand).map((w) => `${w.word} (${w.means})`);
  return `REAL ${language.toUpperCase()} SWEARING (use these the way a native speaker would, with the right grammar and gender; never translate English insults word for word, never print the meanings): ${list.join("; ")}.`;
}

/** For the 0G F0RUM: fresh English ammo, plus a few swears from around the world to throw in. */
export function forumBlock(rand: Rand = Math.random): string {
  const world = pick(
    FOUL_LANGUAGES.filter((l) => !BANKS[l].check),
    4,
    rand,
  ).map((l) => {
    const w = pick(wordsIn(l), 1, rand)[0];
    return `${w.word} (${l}: ${w.means})`;
  });
  return `

FRESH AMMO FOR THIS REPLY (use two or three, never all of it):
${englishBlock(rand)}
- Comeback standard (never copy): ${pick(LINES.comebacks, 2, rand).join(" / ")}
- Swears from around the world, one now and then: ${world.join("; ")}
- If the speaker writes in another language, cuss them back in that language, like a native.`;
}
