// The signed-out home of OG Music (music.ogbot.co.uk). OG Music is a "main shell" sub app: it is meant
// to look and feel exactly like the main OG B0T site, just music-only (the Boss, 2026-12-16: "Make
// music sub app page replicate main music page", and 2026-12-17: make it a proper app with graphics, an
// exact replica of the main site, trimmed to the music page with the store and the library).
//
// So this landing reuses the main site's own pieces — the master logo, the 3D wallpaper backdrop and the
// ModeCards with real cover art — instead of the plain SubAppLanding, with the cards trimmed to the three
// music things: make a track, your library and the store. Sign-in and the free guest track are the
// welcome page's own (it listens for OPEN_AUTH_EVENT / OPEN_GUEST_WIZARD_EVENT), so accounts, O.G CA$H
// and tracks are the same as on OG B0T.
import { Link } from "@tanstack/react-router";
import { Bell, Bot, LineChart, Mic2, ShieldCheck, Share2 } from "lucide-react";
import masterLogo from "@/assets/og-bot-master-logo-900.webp";
import storeArt from "@/assets/og-bot-store.webp";
import musicHubArt from "@/assets/musichub-hero.jpg";
import trackWall from "@/assets/wallpaper/track-280.webp";
import storeWall from "@/assets/wallpaper/store-280.webp";
import vaultWall from "@/assets/wallpaper/vault-280.webp";
import { modeArt } from "@/assets/mode-art";
import { DodgyLogo } from "@/components/welcome/DodgyLogo";
import { ModeCard } from "@/components/welcome/ModeCard";
import { WelcomeBackdrop, type WallpaperCard } from "@/components/layout/WelcomeBackdrop";
import { useSubAppHead } from "./SubAppShell";
import { OPEN_AUTH_EVENT, OPEN_GUEST_WIZARD_EVENT } from "./SubAppLanding";
import type { SubApp } from "./registry";

const POINT_ICONS = {
  mic: Mic2,
  shield: ShieldCheck,
  share: Share2,
  signals: LineChart,
  copier: Bot,
  bell: Bell,
} as const;

// Music-only side art for the wide-screen 3D backdrop (track, store, vault), so the margins never show
// the battle, signals or sports cards that don't belong in the music app.
const MUSIC_CARDS: readonly WallpaperCard[] = [
  { src: trackWall, side: "left", top: 12, size: 150, tilt: 14, depth: 1.0 },
  { src: storeWall, side: "right", top: 16, size: 140, tilt: -14, depth: 0.8 },
  { src: trackWall, side: "left", top: 54, size: 120, tilt: 10, depth: 0.6 },
  { src: vaultWall, side: "right", top: 58, size: 124, tilt: -12, depth: 0.7 },
  { src: storeWall, side: "left", top: 88, size: 100, tilt: 16, depth: 0.5 },
];

const openAuth = () => window.dispatchEvent(new Event(OPEN_AUTH_EVENT));
const openWizard = () => window.dispatchEvent(new Event(OPEN_GUEST_WIZARD_EVENT));

/** Sign in, then land on a members' page (the library or the store), the same way the main site does. */
function openAuthTo(next: string) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("next", next);
    window.history.replaceState(null, "", url.toString());
  } catch {
    // History blocked: sign-in just lands on the home page instead.
  }
  openAuth();
}

export function MusicLanding({ app }: { app: SubApp }) {
  useSubAppHead(app);
  const copy = app.landingCopy;
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-3 pb-10 sm:px-6">
      <WelcomeBackdrop cards={MUSIC_CARDS} />

      {/* Header: the OG B0T logo and a sign-in button, like the main site's top nav. */}
      <header className="flex h-16 items-center justify-between sm:h-20">
        <div className="flex items-center gap-2.5">
          <img
            src={masterLogo}
            alt=""
            width={40}
            height={40}
            className="h-9 w-9 rounded-xl object-cover shadow-glow sm:h-10 sm:w-10"
          />
          <span className="font-display text-lg font-black uppercase tracking-tight sm:text-xl">
            OG B0T <span className="text-accent">Music</span>
          </span>
        </div>
        <button
          type="button"
          onClick={openAuth}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm font-bold text-foreground transition hover:border-white/30"
        >
          Sign in
        </button>
      </header>

      {/* Hero: master logo, a bold display headline and the tagline, matching the main site. */}
      <section className="relative mt-1 text-center sm:mt-4">
        <div className="relative mx-auto w-full max-w-[12rem] sm:max-w-[14rem]">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-[12%] inset-y-[18%] rounded-full bg-glow-primary blur-2xl"
          />
          <DodgyLogo
            src={masterLogo}
            alt="OG B0T logo: the red TV-headed mascot in sunglasses with blue flames"
            size={448}
            aspectRatio="1607 / 1275"
            glow={false}
            priority
            className="relative w-full"
            imageClassName="[mask-image:radial-gradient(ellipse_at_center,black_42%,transparent_72%)]"
          />
          <span
            aria-hidden
            className="og-logo-sweep pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_65%)]"
          />
        </div>

        <h1 className="font-display -mt-1 text-[clamp(2rem,9vw,2.8rem)] font-black uppercase leading-[0.95] tracking-[-0.035em] [text-wrap:balance] sm:text-6xl">
          <span className="wc-pop block">Make a song</span>
          <span className="wc-pop block" style={{ animationDelay: "0.12s" }}>
            about <span className="wc-bounce-soft inline-block italic text-accent">anyone.</span>
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm font-medium text-foreground/85 sm:mt-4 sm:max-w-xl sm:text-lg">
          {app.tagline}. {copy.line}
        </p>
      </section>

      {/* The three music things, as the main site's cover-art ModeCards. */}
      <section className="mx-auto mt-6 w-full max-w-4xl sm:mt-8">
        <h2 className="text-center text-xs font-black uppercase tracking-[0.3em] text-foreground/80 sm:text-sm">
          Your music, your way
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-6">
          <ModeCard
            tone="blue"
            className="og-rise sm:col-span-2"
            image={modeArt.createTrack}
            imageAlt="OG B0T Make a Track cover art"
            eyebrow="AI studio"
            title="Make a Track"
            description="Type a name, pick a style — Nasheed, clean PG or 18+ — and OG B0T writes and sings the whole song."
            cta={copy.guestCta ?? "Make a track free"}
            onClick={openWizard}
          />
          <ModeCard
            tone="crimson"
            className="og-rise"
            style={{ animationDelay: "0.1s" }}
            image={musicHubArt}
            imageAlt="OG B0T music library"
            eyebrow="Your songs"
            title="Library"
            description="Every track you make, with cover art, lyrics and a share link, ready to play."
            cta="Open library"
            onClick={() => openAuthTo("/library")}
          />
          <ModeCard
            tone="gold"
            className="og-rise"
            style={{ animationDelay: "0.2s" }}
            image={storeArt}
            imageAlt="OG Store cover art"
            eyebrow="Store"
            title="O.G CA$H & PRO"
            description="Top up O.G CA$H and unlock PRO for faster tracks and more of them."
            cta="Open store"
            onClick={() => openAuthTo("/store")}
          />
        </div>
      </section>

      {/* The three selling points, kept as the themed glass cards. */}
      <section className="mx-auto mt-8 grid w-full max-w-4xl gap-3 sm:grid-cols-3">
        {copy.points.map((p) => {
          const Icon = POINT_ICONS[p.icon];
          return (
            <div
              key={p.title}
              className="rounded-2xl border border-white/10 bg-card/60 p-4 backdrop-blur-md"
            >
              <Icon className="h-6 w-6" style={{ color: app.accent }} aria-hidden />
              <p className="mt-3 font-bold">{p.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
            </div>
          );
        })}
      </section>
      {copy.note ? (
        <p className="mt-6 text-center text-xs text-muted-foreground">{copy.note}</p>
      ) : null}

      <footer className="mt-auto pt-12 text-center text-xs text-muted-foreground">
        <p>
          {app.name} by OG Streamz ·{" "}
          <Link to="/terms" className="underline underline-offset-4">
            Terms
          </Link>{" "}
          ·{" "}
          <Link to="/delete-account" className="underline underline-offset-4">
            Delete account
          </Link>
        </p>
      </footer>
    </div>
  );
}
