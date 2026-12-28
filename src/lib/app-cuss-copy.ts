// What the phone app says about cussing OG B0T. There it's always the under-18 version (age-mode.ts): a private
// chat, no swearing, and no 0G F0RUM room or O.G CA$H for insults. Google rejects apps that promise what they
// don't have, so the website's 0G F0RUM and Foul Mouth words must never show in the app.
import { modeArt } from "@/assets/mode-art";

/** The mode card that takes the 0G F0RUM card's place. */
export const APP_CUSS_CARD = {
  image: modeArt.cussChat,
  imageAlt: "OG B0T badge",
  eyebrow: "Private chat",
  title: "Cuss OG B0T",
  description: "Trade playful insults, one to one. No swearing.",
  cta: "Start cussing",
} as const;

/** Drops PRO perks the phone app doesn't have (Foul Mouth, the 0G F0RUM). */
export function perksForApp<T extends string | readonly string[]>(
  perks: readonly T[],
  native: boolean,
): T[] {
  if (!native) return [...perks];
  return perks.filter(
    (p) => !/foul.?mouth|battle zone|0G F0RUM|unfiltered/i.test([p].flat().join(" ")),
  );
}
