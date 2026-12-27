// Home and landing mode-card art with a 480px copy for phones, where each
// card is about 180px wide; the 960px original is only fetched for big
// screens (see ModeCard's srcSet/sizes).
import battleZone from "./og-bot-battle-zone.webp";
import battleZone480 from "./og-bot-battle-zone-480.webp";
// The phone app has no Battle Zone (app-cuss-copy.ts): the store icon stands in.
import cussChat from "./og-bot-cuss-480.webp";
import createTrack from "./og-bot-create-track.webp";
import createTrack480 from "./og-bot-create-track-480.webp";
import sportsGuide from "./og-bot-sports-guide-badge.webp";
import carrom from "./og-carrom.webp";
import carrom480 from "./og-carrom-480.webp";
import signals from "./og-signals.webp";
import signals480 from "./og-signals-480.webp";
import ogKeys from "./og-keys.webp";
import ogKeys480 from "./og-keys-480.webp";
// Sister apps for families (2026-11-30): CoDUB (badge from its 3D welcome scene) and Squishy City (its app icon).
import codub from "./og-codub.webp";
import codub480 from "./og-codub-480.webp";
import squishyCity from "./og-squishy-city.webp";
import squishyCity480 from "./og-squishy-city-480.webp";

// PRINTME3D (2026-12-22): the Boss's "3D Printing" badge with one of our own sample models in OG B0T's hand
// (made by scripts/make-art.py in the PRINTME3D repo).
import printing3d from "./og-3d-printing.webp";
import printing3d480 from "./og-3d-printing-480.webp";

export type ModeArt = { src: string; srcSet: string };

const art = (small: string, full: string): ModeArt => ({
  src: full,
  srcSet: `${small} 480w, ${full} 960w`,
});

export const modeArt = {
  battleZone: art(battleZone480, battleZone),
  cussChat: { src: cussChat, srcSet: `${cussChat} 480w` },
  createTrack: art(createTrack480, createTrack),
  // Already 480px.
  sportsGuide: { src: sportsGuide, srcSet: `${sportsGuide} 480w` },
  carrom: art(carrom480, carrom),
  signals: art(signals480, signals),
  // Coming-soon teaser (scripts/brand/make-og-keys-teaser.py, from the master logo).
  ogKeys: art(ogKeys480, ogKeys),
  codub: art(codub480, codub),
  squishyCity: art(squishyCity480, squishyCity),
  printing3d: art(printing3d480, printing3d),
};
