// The signed-out home of a sub app (Roast Tracks, OG Signals): shown on the welcome page in sub app mode
// in place of OG B0T's landing. Sign-in and the free guest track are the welcome page's own (it listens
// for these two events), so accounts, coins and tracks are the same as on OG B0T. The words come from
// the app's entry in registry.ts.
import { Link } from "@tanstack/react-router";
import { Bell, Bot, LineChart, Mic2, ShieldCheck, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSubAppHead } from "./SubAppShell";
import { SubAppBackdrop, SubAppHeroLogo, SubAppMark } from "./SubAppTheme";
import type { SubApp } from "./registry";

/** The welcome page's events (welcome.tsx: OPEN_AUTH, OPEN_WIZARD). */
export const OPEN_AUTH_EVENT = "og:open-auth";
export const OPEN_GUEST_WIZARD_EVENT = "og:open-guest-wizard";

const POINT_ICONS = {
  mic: Mic2,
  shield: ShieldCheck,
  share: Share2,
  signals: LineChart,
  copier: Bot,
  bell: Bell,
} as const;

export function SubAppLanding({ app }: { app: SubApp }) {
  useSubAppHead(app);
  const openAuth = () => window.dispatchEvent(new Event(OPEN_AUTH_EVENT));
  const openWizard = () => window.dispatchEvent(new Event(OPEN_GUEST_WIZARD_EVENT));
  const copy = app.landingCopy;
  return (
    <div className="relative mx-auto flex min-h-dvh max-w-3xl flex-col px-4 pb-10">
      <SubAppBackdrop app={app} />
      <header className="flex h-16 items-center justify-between sm:h-20">
        <SubAppMark app={app} />
        <button
          type="button"
          onClick={openAuth}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm font-bold text-foreground hover:border-white/30"
        >
          Sign in
        </button>
      </header>

      <section className="mt-2 text-center sm:mt-6">
        <SubAppHeroLogo />
        <h1 className="font-display -mt-2 text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
          {copy.title}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base font-medium text-foreground/85 sm:text-lg">
          {app.tagline}. {copy.line}
        </p>
        <div className="mx-auto mt-8 grid max-w-sm gap-3">
          {copy.guestCta ? (
            <>
              <Button
                size="lg"
                onClick={openWizard}
                className="h-14 rounded-2xl text-base font-black uppercase tracking-wide shadow-glow"
              >
                {copy.guestCta}
              </Button>
              <button
                type="button"
                onClick={openAuth}
                className="min-h-12 rounded-2xl border border-white/15 text-base font-bold text-foreground hover:border-white/30"
              >
                Sign in or join
              </button>
            </>
          ) : (
            <Button
              size="lg"
              onClick={openAuth}
              className="h-14 rounded-2xl text-base font-black uppercase tracking-wide shadow-glow"
            >
              Sign in or join
            </Button>
          )}
        </div>
      </section>

      <section className="mt-12 grid gap-3 sm:grid-cols-3">
        {copy.points.map((p) => {
          const Icon = POINT_ICONS[p.icon];
          return (
            <div
              key={p.title}
              className="rounded-2xl border border-white/10 bg-card/50 p-4 backdrop-blur-md"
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
