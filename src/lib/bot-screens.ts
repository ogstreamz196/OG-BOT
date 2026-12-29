/**
 * The buttons each bot shows in a chat, for the Bots page preview. Telegram can't be asked for
 * these (it only reports the "/" menus), so they are written here to match the bots' own code.
 * `bot-look.test.ts` fails when a label here is no longer in that code.
 */
export type ChatScreen = {
  title: string;
  who: string;
  /** What the message above the buttons says, when there is one. */
  says?: string;
  /** Buttons under the message. */
  buttons?: string[][];
  /** The bar that stays above the keyboard. */
  bar?: string[][];
};

/** OG B0T, in a private chat. */
export const MAIN_SCREENS: ChatScreen[] = [
  {
    title: "Bottom bar",
    who: "Members",
    says: "🤖 OG B0T · type anything or tap below 👇",
    bar: [["📂 Menu", "🧹 Clear chat"]],
  },
  {
    title: "Bottom bar",
    who: "You",
    says: "🤖 OG B0T · type anything or tap below 👇",
    bar: [["⚡ Generate Signal Now"], ["📂 Menu", "🧹 Clear chat"]],
  },
  {
    title: "Bottom bar",
    who: "Before someone connects their account",
    bar: [["🧹 Clear chat", "🌐 OGBOT.CO.UK"]],
  },
  {
    title: "OG Menu",
    who: "Members, after tapping 📂 Menu",
    says: "📂 OG Menu\nEverything important, one tap away 👇",
    buttons: [
      ["😇 Foul mouth: OFF · tap to turn on"],
      ["🎧 My tracks", "💰 O.G CA$H"],
      ["👑 PRO & Vault", "⚽ Sports Guide"],
      ["📈 Copy trading", "❓ Help"],
      ["🔓 Unlink Telegram"],
      ["🌐 Open OGBOT.CO.UK"],
    ],
  },
  {
    title: "OG Menu",
    who: "You get one more row",
    buttons: [["📊 Stats", "👥 Users"]],
  },
];

/** A copy trading bot, in the Boss's chat. */
export const COPY_SCREENS: ChatScreen[] = [
  {
    title: "Bottom bar",
    who: "You",
    bar: [
      ["⚙️ Copier settings", "🧪 BTC test trade"],
      ["👥 Copier users", "🧹 Purge & reset"],
      ["⚡ Generate Signal Now", "💰 Close trades"],
    ],
  },
];

/** The screens known for a bot: "main", or a worker by its job. Empty when none are written down. */
export const screensFor = (id: string, role?: string): ChatScreen[] =>
  id === "main" ? MAIN_SCREENS : role === "copy" ? COPY_SCREENS : [];
