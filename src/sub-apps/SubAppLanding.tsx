// The signed-out home of a sub app (Roast Tracks): shown on the welcome page in sub app mode in place
// of OG B0T's landing. Sign-in and the free guest track are the welcome page's own (it listens for
// these two events), so accounts, coins and tracks are the same as on OG B0T.
import { Link } from "@tanstack/react-router";
import { Flame, Mic2, ShieldCheck, Share2 } from "lucide-react";
import { SubAppMark, useSubAppHead } from "./SubAppShell";
import type { SubApp } from "./registry";

/** The welcome page's events (welcome.tsx: OPEN_AUTH, OPEN_WIZARD). */
export const OPEN_AUTH_EVENT = "og:open-auth";
export const OPEN_GUEST_WIZARD_EVENT = "og:open-guest-wizard";

const POINTS = [
  {
    icon: Mic2,
    title: "Real vocals, full song",
    text: "Say who it's for and what they did. OG B0T writes the bars and sings the whole track.",
  },
  {
    icon: ShieldCheck,
    title: "PG or 18+",
    text: "PG still goes for the jugular with savage insults, just no swearing. 18+ has no filter.",
  },
  {
    icon: Share2,
    title: "Cover art and a share link",
    text: "Every track gets its own artwork and a link to send to the group chat.",
  },
];

export function SubAppLanding({ app }: { app: SubApp }) {
  useSubAppHead(app);
  const openAuth = () => window.dispatchEvent(new Event(OPEN_AUTH_EVENT));
  const openWizard = () => window.dispatchEvent(new Event(OPEN_GUEST_WIZARD_EVENT));
  return (
    <div className="relative mx-auto flex min-h-dvh max-w-3xl flex-col px-5 pb-10">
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

      <section className="mt-6 text-center sm:mt-12">
        <span
          className="mx-auto grid h-20 w-20 place-items-center rounded-3xl shadow-glow"
          style={{ background: app.accent }}
          aria-hidden
        >
          <Flame className="h-11 w-11 text-white" />
        </span>
        <h1 className="font-display mt-6 text-4xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
          Diss them in a song
        </h1>
        <p className="mx-auto mt-4 max-w-md text-base text-muted-foreground sm:text-lg">
          {app.tagline}. Type a name, pick a style, and OG B0T cooks a track they'll never live
          down.
        </p>
        <div className="mx-auto mt-8 grid max-w-sm gap-3">
          <button
            type="button"
            onClick={openWizard}
            className="min-h-14 rounded-2xl text-lg font-black uppercase tracking-wide text-white shadow-glow"
            style={{ background: app.accent }}
          >
            Make a track free
          </button>
          <button
            type="button"
            onClick={openAuth}
            className="min-h-12 rounded-2xl border border-white/15 text-base font-bold text-foreground hover:border-white/30"
          >
            Sign in or join
          </button>
        </div>
      </section>

      <section className="mt-12 grid gap-3 sm:grid-cols-3">
        {POINTS.map((p) => (
          <div key={p.title} className="rounded-2xl border border-white/10 bg-card/60 p-4">
            <p.icon className="h-6 w-6" style={{ color: app.accent }} aria-hidden />
            <p className="mt-3 font-bold">{p.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
          </div>
        ))}
      </section>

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
