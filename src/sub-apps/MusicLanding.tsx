// The signed-out home of Di55 TRACKZ (music.ogbot.co.uk). Di55 TRACKZ is a "main shell" sub app: it is meant
// to look and feel exactly like the main OG B0T site, just music-only (the Boss, 2026-12-16: "Make
// music sub app page replicate main music page", and 2026-12-17: make it a proper app with graphics, an
// exact replica of the main site, trimmed to the music page with the store and the library).
//
// So this landing reuses the main site's own pieces — the master logo, the 3D wallpaper backdrop and the
// ModeCards with real cover art — instead of the plain SubAppLanding, with the cards trimmed to the three
// music things: make a track, your library and the store. Since 2026-12-31 (the Boss: "keep same theme but improve it
// next level with characters") the first screen has the button and a sample to play, the characters gallery follows,
// and the library and store are small cards. Sign-in and the free guest track are the
// welcome page's own (it listens for OPEN_AUTH_EVENT / OPEN_GUEST_WIZARD_EVENT), so accounts, O.G CA$H
// and tracks are the same as on OG B0T.
import { Link } from "@tanstack/react-router";
import { ArrowRight, Coins, Disc3 } from "lucide-react";
import masterLogo from "@/assets/og-bot-master-logo-900.webp";
import trackWall from "@/assets/wallpaper/track-280.webp";
import storeWall from "@/assets/wallpaper/store-280.webp";
import { DodgyLogo } from "@/components/welcome/DodgyLogo";
import { WelcomeBackdrop, type WallpaperCard } from "@/components/layout/WelcomeBackdrop";
import type { WizardDraft } from "@/components/library/CreateNowWizard";
import type { Character } from "@/content/characters";
import { CharacterGallery } from "./CharacterGallery";
import { SampleTrack } from "./SampleTrack";
import { useSubAppHead } from "./SubAppShell";
import { OPEN_AUTH_EVENT, OPEN_GUEST_WIZARD_EVENT } from "./SubAppLanding";
import type { SubApp } from "./registry";

// Music-only side art for the wide-screen 3D backdrop (track and store), so the margins never show
// the battle, signals, sports or Vault cards that don't belong in the music app.
const MUSIC_CARDS: readonly WallpaperCard[] = [
  { src: trackWall, side: "left", top: 12, size: 150, tilt: 14, depth: 1.0 },
  { src: storeWall, side: "right", top: 16, size: 140, tilt: -14, depth: 0.8 },
  { src: trackWall, side: "left", top: 54, size: 120, tilt: 10, depth: 0.6 },
  { src: trackWall, side: "right", top: 58, size: 124, tilt: -12, depth: 0.7 },
  { src: storeWall, side: "left", top: 88, size: 100, tilt: 16, depth: 0.5 },
];

const openAuth = () => window.dispatchEvent(new Event(OPEN_AUTH_EVENT));
const openWizard = () => window.dispatchEvent(new Event(OPEN_GUEST_WIZARD_EVENT));

/** The song wizard with this character's story started; the visitor adds the name and finishes it. */
function dissLike(c: Character) {
  const draft: WizardDraft = {
    title: "",
    subjectName: "",
    description: c.story,
    styles: ["Rap"],
    gender: "Mix voice",
    languages: [],
    vocalsOnly: false,
    beatPath: "",
    beatName: "",
    targetMinutes: 3,
    isPublic: true,
  };
  window.dispatchEvent(new CustomEvent(OPEN_GUEST_WIZARD_EVENT, { detail: { draft } }));
}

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
            0G B0T <span className="text-accent">Di55 TRACKZ</span>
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
          <span className="wc-pop block">Drop a diss</span>
          <span className="wc-pop block" style={{ animationDelay: "0.12s" }}>
            track on <span className="wc-bounce-soft inline-block italic text-accent">anyone.</span>
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm font-medium text-foreground/85 sm:mt-4 sm:max-w-xl sm:text-lg">
          {copy.line} Clean or 18+, your call.
        </p>
        <div className="mx-auto mt-5 flex max-w-md flex-col gap-2.5 sm:max-w-lg sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={openWizard}
            className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-base font-black uppercase tracking-wide text-primary-foreground shadow-glow transition hover:brightness-110"
          >
            {copy.guestCta ?? "Make a track"}
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
          </button>
          <SampleTrack className="sm:min-h-14" />
        </div>
      </section>

      <CharacterGallery onDiss={dissLike} />

      {/* How it goes, in the order it happens. */}
      <section aria-labelledby="how-title" className="mx-auto mt-10 w-full max-w-5xl sm:mt-14">
        <h2
          id="how-title"
          className="font-display text-[1.7rem] font-black uppercase leading-none tracking-tight sm:text-4xl"
        >
          Three steps. One track.
        </h2>
        <ol className="mt-4 grid gap-x-8 sm:grid-cols-3">
          {copy.points.map((p, i) => (
            <li
              key={p.title}
              className="flex gap-4 border-t border-white/10 py-4 sm:flex-col sm:gap-2"
            >
              <span
                aria-hidden
                className="font-display text-4xl font-black leading-none text-destructive"
              >
                {i + 1}
              </span>
              <span>
                <span className="block font-bold">{p.title}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{p.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Members' pages: small, so nothing competes with making a track. */}
      <section aria-label="Your songs and the store" className="mx-auto mt-6 w-full max-w-5xl">
        <div className="grid grid-cols-2 gap-3">
          <PlaceButton
            icon={<Disc3 className="h-6 w-6 text-destructive" aria-hidden />}
            title="My tracks"
            text="Everything you've made"
            onClick={() => openAuthTo("/library")}
          />
          <PlaceButton
            icon={<Coins className="h-6 w-6 text-amber-300" aria-hidden />}
            title="O.G CA$H & PRO"
            text="More tracks, faster"
            onClick={() => openAuthTo("/store")}
          />
        </div>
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

function PlaceButton({
  icon,
  title,
  text,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-24 flex-col items-start justify-between gap-3 rounded-2xl border border-white/12 bg-card/80 p-4 text-left transition hover:border-white/35 sm:flex-row sm:items-center sm:justify-start sm:gap-4"
    >
      {icon}
      <span>
        <span className="block font-black uppercase tracking-wide">{title}</span>
        <span className="block text-xs text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}
