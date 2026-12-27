// What the phone app says about cussing OG B0T. There it's always the under-18 version (age-mode.ts): a private
// chat, no swearing, and no Battle Zone room or O.G CA$H for insults. Google rejects apps that promise what they
// don't have, so the website's Battle Zone and Foul Mouth words must never show in the app.
import { modeArt } from "@/assets/mode-art";

/** The mode card that takes the Battle Zone card's place. */
export const APP_CUSS_CARD = {
  image: modeArt.cussChat,
  imageAlt: "OG B0T badge",
  eyebrow: "Private chat",
  title: "Cuss OG B0T",
  description: "Trade playful insults, one to one. No swearing.",
  cta: "Start cussing",
} as const;

/** Drops PRO perks the phone app doesn't have (Foul Mouth, the Battle Zone). */
export function perksForApp<T extends string | readonly string[]>(
  perks: readonly T[],
  native: boolean,
): T[] {
  if (!native) return [...perks];
  return perks.filter((p) => !/foul.?mouth|battle zone|unfiltered/i.test([p].flat().join(" ")));
}
