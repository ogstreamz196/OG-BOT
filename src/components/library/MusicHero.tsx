// The top of the members' music page, in the Di55 TRACKZ look (the Boss, 2027-01-01: "make it look like diss tracks
// app"): the logo, the big headline, one button and a sample, as on its front page (MusicLanding.tsx). Kept shorter
// than that page, with the member's name, balance and a way to their tracks, so it never looks signed out.
import { ArrowRight, Coins, Disc3 } from "lucide-react";
import type { ReactNode } from "react";
import masterLogo from "@/assets/og-bot-master-logo-900.webp";
import { DodgyLogo } from "@/components/welcome/DodgyLogo";
import { SampleTrack } from "@/sub-apps/SampleTrack";

export function MusicHero({
  firstName,
  balance,
  price,
  minutes,
  trackCount,
  busy,
  onMake,
  onLibrary,
  children,
}: {
  firstName: string;
  balance: number;
  /** What a track costs, in words. */
  price: string;
  minutes: number;
  trackCount: number;
  /** A track is being made: its progress is the focus, so the button steps aside. */
  busy: boolean;
  onMake: () => void;
  onLibrary: () => void;
  /** The live status lights. */
  children?: ReactNode;
}) {
  return (
    <header data-testid="library-hero" className="relative pt-2 text-center">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm font-bold">Hey {firstName}</p>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-card/70 px-3.5 py-1.5">
          <Coins className="h-4 w-4 text-amber-300" aria-hidden />
          <span className="font-black tabular-nums">{balance}</span>
          <span className="text-xs font-bold text-muted-foreground">O.G CA$H</span>
        </span>
      </div>

      <div className="relative mx-auto mt-1 w-full max-w-[8.5rem] sm:max-w-[11rem]">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[12%] inset-y-[18%] rounded-full bg-glow-primary blur-2xl"
        />
        <DodgyLogo
          src={masterLogo}
          alt="OG B0T logo: the red TV-headed mascot in sunglasses with blue flames"
          size={352}
          aspectRatio="1607 / 1275"
          glow={false}
          priority
          className="relative w-full"
          imageClassName="[mask-image:radial-gradient(ellipse_at_center,black_42%,transparent_72%)]"
        />
      </div>

      <h1 className="font-display -mt-1 text-[clamp(1.9rem,8.6vw,2.6rem)] font-black uppercase leading-[0.95] tracking-[-0.035em] sm:text-6xl">
        <span className="wc-pop block">Drop a diss</span>
        <span className="wc-pop block" style={{ animationDelay: "0.12s" }}>
          track on <span className="wc-bounce-soft inline-block italic text-accent">anyone.</span>
        </span>
      </h1>

      {!busy && (
        <>
          <div className="mx-auto mt-5 flex max-w-md flex-col gap-2.5 sm:max-w-2xl sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={onMake}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-base font-black uppercase tracking-wide text-primary-foreground shadow-glow transition hover:brightness-110"
            >
              Make a track
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
            </button>
            <div className="grid grid-cols-2 gap-2.5 sm:flex">
              <SampleTrack className="px-3 sm:min-h-14 sm:px-5" />
              <button
                type="button"
                onClick={onLibrary}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-white/20 bg-background/70 px-3 text-sm font-black uppercase tracking-wide transition hover:border-white/45 sm:min-h-14 sm:px-5"
              >
                <Disc3 className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
                My tracks
                {trackCount > 0 && (
                  <span className="tabular-nums text-muted-foreground">{trackCount}</span>
                )}
              </button>
            </div>
          </div>
          <p className="mt-3 text-sm text-foreground/85">
            {price} · {minutes} min
          </p>
        </>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
        {children}
      </div>
    </header>
  );
}
