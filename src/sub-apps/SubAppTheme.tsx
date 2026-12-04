// The sub app's look (Roast Tracks, the Boss 2026-12-03: "use the home page theme and the OG B0T logo,
// merged into the wallpaper so it doesn't get in the way"). Same wallpaper as ogbot.co.uk (blobs,
// glow, embers, side art on wide screens), with only the music art at the sides, and the master logo
// faded into the page the way the home page shows it.
import masterLogo from "@/assets/og-bot-master-logo.webp";
import track from "@/assets/wallpaper/track-280.webp";
import battle from "@/assets/wallpaper/battle-280.webp";
import store from "@/assets/wallpaper/store-280.webp";
import signals from "@/assets/wallpaper/signals-280.webp";
import { WelcomeBackdrop, type WallpaperCard } from "@/components/layout/WelcomeBackdrop";
import { ogBotLogo } from "@/assets/ogbot-logo";
import { cn } from "@/lib/utils";
import type { SubApp } from "./registry";

/** Side art for the track app: tracks, the cuss battle and coins only (no signals, no Vault). */
export const SUB_APP_CARDS: readonly WallpaperCard[] = [
  { src: track, side: "left", top: 14, size: 150, tilt: 14, depth: 1.0 },
  { src: battle, side: "right", top: 12, size: 140, tilt: -14, depth: 0.8 },
  { src: store, side: "left", top: 52, size: 124, tilt: 10, depth: 0.6 },
  { src: track, side: "right", top: 50, size: 132, tilt: -10, depth: 1.0 },
  { src: battle, side: "left", top: 84, size: 108, tilt: 16, depth: 0.7 },
  { src: store, side: "right", top: 86, size: 104, tilt: -12, depth: 0.6 },
];

/** Side art for OG Signals: the signals and the store (website only, so the Signals card can show). */
export const SIGNALS_APP_CARDS: readonly WallpaperCard[] = [
  { src: signals, side: "left", top: 14, size: 150, tilt: 14, depth: 1.0 },
  { src: store, side: "right", top: 12, size: 140, tilt: -14, depth: 0.8 },
  { src: signals, side: "right", top: 50, size: 132, tilt: -10, depth: 1.0 },
  { src: store, side: "left", top: 52, size: 124, tilt: 10, depth: 0.6 },
  { src: signals, side: "left", top: 84, size: 108, tilt: 16, depth: 0.7 },
  { src: store, side: "right", top: 86, size: 104, tilt: -12, depth: 0.6 },
];

export function SubAppBackdrop({ app }: { app?: SubApp }) {
  return <WelcomeBackdrop cards={app?.art === "signals" ? SIGNALS_APP_CARDS : SUB_APP_CARDS} />;
}

/** The big OG B0T logo, fading into the wallpaper at its edges, with the home page's light sweep. */
export function SubAppHeroLogo({ className }: { className?: string }) {
  return (
    <div className={cn("relative mx-auto w-full max-w-[13rem] sm:max-w-[15rem]", className)}>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] inset-y-[18%] rounded-full bg-glow-primary blur-2xl"
      />
      <img
        src={masterLogo}
        alt="OG B0T logo"
        width={512}
        height={407}
        decoding="async"
        fetchPriority="high"
        draggable={false}
        className="relative block h-auto w-full [mask-image:radial-gradient(ellipse_at_center,black_42%,transparent_72%)]"
      />
      <span
        aria-hidden
        className="og-logo-sweep pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_65%)]"
      />
    </div>
  );
}

/** The header mark: the OG B0T mascot and the app's name, "by OG B0T" under it. */
export function SubAppMark({ app, className }: { app: SubApp; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <img
        src={ogBotLogo.small}
        alt=""
        aria-hidden
        width={40}
        height={40}
        className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-glow ring-1 ring-white/15"
      />
      <span className="leading-none">
        <span className="font-display block text-lg font-black uppercase tracking-tight">
          {app.shortName}
        </span>
        <span className="mt-0.5 block text-[0.62rem] font-semibold uppercase tracking-[0.22em] text-foreground/70">
          by OG B0T
        </span>
      </span>
    </span>
  );
}
