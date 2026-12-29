import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Users, MessageCircle, Loader2 } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { OgChat } from "@/components/messenger/OgChat";
import { CommunityRoom } from "@/components/messenger/CommunityRoom";

import { Skeleton } from "@/components/ui/skeleton";
import {
  useMessengerMode,
  useSetMessengerMode,
  type MessengerMode,
} from "@/hooks/use-messenger-mode";
import { useFoulMouth } from "@/hooks/use-foul-mouth";
import { useFillViewport } from "@/hooks/use-fill-viewport";
import { useAuth } from "@/hooks/use-auth";
import { modeHeading, nextMode, toggleAriaLabel } from "@/lib/messenger-mode-labels";
import { MessengerWelcomeDialog } from "@/components/messenger/MessengerWelcomeDialog";

import { ogBotLogo } from "@/assets/ogbot-logo";
import { Capacitor } from "@capacitor/core";
import { useSubApp } from "@/sub-apps/current";
import { useRole } from "@/hooks/use-role";
import { useAge, useSavagePass } from "@/hooks/use-age";

export const Route = createFileRoute("/_authenticated/messenger")({
  component: MessengerPage,
  validateSearch: (search: Record<string, unknown>) => ({
    live: [true, 1, "1"].includes(search.live as never) ? true : undefined,
  }),
  head: () => ({
    meta: [
      { title: "0G F0RUM — Foul-Mouth AI Cuss Battles & Diss Tracks" },
      {
        name: "description",
        content:
          "Step into the 0G F0RUM and trade insults with foul-mouth OG B0T. Earn O.G CA$H, then get a savage AI diss track cooked about you.",
      },
      {
        property: "og:title",
        content: "0G F0RUM — Foul-Mouth AI Cuss Battles & Diss Tracks",
      },
      {
        property: "og:description",
        content:
          "Step into the 0G F0RUM and trade insults with foul-mouth OG B0T. Earn O.G CA$H, then get a savage AI diss track cooked about you.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://ogbot.co.uk/messenger" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://ogbot.co.uk/messenger" }],
  }),
});

function MessengerPage() {
  const { live: initialLive } = Route.useSearch();
  const { mode: savedMode, isReady: modeReady } = useMessengerMode();
  // The 0G F0RUM room swears: 18+ on the website only (age-mode.ts). Everyone else cusses OG B0T one to one.
  const age = useAge();
  const pass = useSavagePass(age.savage);
  const mode: MessengerMode = age.savage ? savedMode : "loner";
  const isReady = modeReady && age.ready;
  const setMode = useSetMessengerMode();
  const { foulMouth: foulChoice } = useFoulMouth();
  const { isVip, isDev } = useRole();
  // The red foul-mouth look only when the member really has it (the server's rule).
  const foulMouth = age.savage && (isVip || isDev || pass) && foulChoice;
  const { user } = useAuth();
  const [greetOpen, setGreetOpen] = useState(false);
  // A question from the start screen, sent once by the Ask OG B0T chat when it's on the page.
  const [history, setHistory] = useState(0);
  const [asked, setAsked] = useState<{ text: string; at: number } | null>(null);

  // Every visit starts on "Ask me anything". Only a ?live=1 link, and the 0G F0RUM's own web address, go straight
  // into the room.
  const forumSite = useSubApp()?.id === "og-forum" && !Capacitor.isNativePlatform();
  useEffect(() => {
    if (!isReady) return;
    if ((initialLive || forumSite) && age.savage) {
      if (mode !== "community") setMode.mutate("community");
      return;
    }
    setGreetOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, age.savage]);

  const isCommunity = mode === "community";
  // The 0G F0RUM is the Battle Zone on its own: the whole screen, none of the site's menus around it (the Boss, 2026-12-29).
  const room = isCommunity && isReady;

  // Stepping into the 0G F0RUM is what starts the background soundtrack.
  useEffect(() => {
    if (!isReady || !isCommunity || greetOpen) return;
    window.dispatchEvent(new Event("og:background-music-enter-battle"));
  }, [isReady, isCommunity, greetOpen]);

  function goFromGreet(next: MessengerMode, then?: () => void) {
    // Don't wait for the save: it only decides what's behind this screen next time.
    if (next !== mode) setMode.mutate(next);
    setGreetOpen(false);
    then?.();
  }

  function requestSwitch() {
    setMode.mutate(nextMode(mode));
  }

  const { ref: fillRef, height: fillHeight, pin: kbPin } = useFillViewport<HTMLDivElement>(0);

  // While pinned above the keyboard or filling the screen, ancestors with transform/filter would
  // trap position:fixed inside them — neutralise those for the duration.
  useEffect(() => {
    if (!(kbPin || room) || !fillRef.current) return;
    const touched: Array<[HTMLElement, string, string, string, string]> = [];
    let el = fillRef.current.parentElement;
    while (el && el !== document.body) {
      const cs = getComputedStyle(el);
      if (
        cs.transform !== "none" ||
        cs.filter !== "none" ||
        (cs as CSSStyleDeclaration & { backdropFilter?: string }).backdropFilter !== "none" ||
        cs.perspective !== "none" ||
        /paint|layout|strict|content/.test(cs.contain) ||
        /transform|filter/.test(cs.willChange)
      ) {
        touched.push([
          el,
          el.style.transform,
          el.style.filter,
          el.style.animation,
          el.style.contain,
        ]);
        el.style.animation = "none";
        el.style.transform = "none";
        el.style.filter = "none";
        el.style.setProperty("backdrop-filter", "none");
        el.style.contain = "none";
      }
      el = el.parentElement;
    }
    return () => {
      for (const [n, t, f, a, c] of touched) {
        n.style.transform = t;
        n.style.filter = f;
        n.style.animation = a;
        n.style.contain = c;
        n.style.removeProperty("backdrop-filter");
      }
    };
  }, [kbPin, room, fillRef]);

  // The site behind the room can't be tabbed to or read out. Not the notices, which share the page with it.
  useEffect(() => {
    if (!room) return;
    const off: Element[] = [];
    let el: HTMLElement | null = fillRef.current;
    while (el?.parentElement && el !== document.body) {
      for (const other of el.parentElement === document.body ? [] : el.parentElement.children) {
        if (other === el || other.hasAttribute("inert")) continue;
        if (other.matches('[aria-label^="Notifications"]')) continue;
        if (other.querySelector('[aria-label^="Notifications"]')) continue;
        other.setAttribute("inert", "");
        off.push(other);
      }
      el = el.parentElement;
    }
    return () => off.forEach((o) => o.removeAttribute("inert"));
  }, [room, fillRef]);

  // Coming back from the full screen, the chat has to measure its space again.
  useEffect(() => {
    if (!room) window.dispatchEvent(new Event("resize"));
  }, [room]);

  // Lock the outer page on the messenger so only the chat list scrolls and the
  // phone keyboard can't shove the header off the top of the screen.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = [html.style.overflow, body.style.overflow, html.style.overscrollBehavior];
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    const pin = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    window.addEventListener("scroll", pin, { passive: true });
    window.visualViewport?.addEventListener("resize", pin);
    return () => {
      [html.style.overflow, body.style.overflow, html.style.overscrollBehavior] = prev as [
        string,
        string,
        string,
      ];
      window.removeEventListener("scroll", pin);
      window.visualViewport?.removeEventListener("resize", pin);
    };
  }, []);

  return (
    <DashboardShell title={modeHeading(mode)}>
      <div
        ref={fillRef}
        style={
          kbPin
            ? {
                position: "fixed",
                top: kbPin.top,
                left: 0,
                right: 0,
                height: kbPin.height,
                margin: 0,
                zIndex: 60,
              }
            : room
              ? // Over the menus and the bottom bar, under dialogs and drop-downs.
                { position: "fixed", inset: 0, margin: 0, zIndex: 45 }
              : fillHeight
                ? { height: fillHeight }
                : undefined
        }
        className={`relative -mx-4 -mt-5 -mb-[calc(env(safe-area-inset-bottom)+72px+1.25rem)] flex flex-col overflow-hidden font-sans sm:-mx-6 sm:-mt-8 sm:-mb-[calc(env(safe-area-inset-bottom)+72px+2rem)] md:-mb-8 lg:-mx-8 lg:-mt-10 lg:-mb-10 ${kbPin || room ? "safe-top safe-bottom safe-x bg-background" : ""} ${foulMouth ? "hell-aura" : ""}`}
      >
        {foulMouth && (
          <>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(239,68,68,0.35),transparent_60%),radial-gradient(ellipse_at_bottom,rgba(220,38,38,0.3),transparent_65%)] animate-pulse"
            />
          </>
        )}
        <div
          className={`flex min-h-0 w-full flex-1 flex-col overflow-hidden border-0 ${foulMouth ? "bg-gradient-to-b from-[#1a0505]/95 via-[#220808]/90 to-[#0d0202]/95" : "bg-card/60"}`}
        >
          {/* The room has its own header (ArenaHeader) with the way out. */}
          {room ? null : (
            <header
              className={`relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border/60 px-2.5 py-1.5 backdrop-blur-xl transition-colors sm:gap-3 sm:px-4 sm:py-2 ${
                isCommunity
                  ? "bg-gradient-to-r from-cyan-500/20 via-sky-500/10 to-fuchsia-500/15"
                  : "bg-gradient-to-r from-primary/15 via-card/90 to-card/80"
              }`}
            >
              <div className="relative shrink-0">
                <span
                  aria-hidden
                  className={`absolute -inset-1 rounded-full blur-md ${
                    isCommunity
                      ? "bg-gradient-to-br from-cyan-400/40 via-fuchsia-500/30 to-transparent"
                      : "bg-gradient-to-br from-primary/40 via-fuchsia-500/30 to-transparent"
                  }`}
                />
                {isCommunity ? (
                  <span className="relative grid h-8 w-8 place-items-center rounded-full bg-cyan-500/25 ring-1 ring-cyan-400/60 sm:h-9 sm:w-9">
                    <Users className="h-4 w-4 text-cyan-100 sm:h-5 sm:w-5" />
                  </span>
                ) : (
                  <img
                    src={ogBotLogo.small}
                    alt="OG B0T"
                    className="relative h-8 w-8 rounded-full object-cover ring-1 ring-primary/60 sm:h-9 sm:w-9"
                  />
                )}
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-400 sm:h-3 sm:w-3" />
              </div>

              <div className="min-w-0 flex-1 basis-0">
                <h1 className="truncate text-[13px] font-extrabold leading-tight sm:text-base">
                  {modeHeading(mode)}
                </h1>

                <p className="flex items-center gap-1 truncate text-[0.7rem] font-medium text-emerald-400 sm:text-xs">
                  <span className="relative inline-flex h-2 w-2 shrink-0">
                    <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/70" />
                    <span className="relative inline-block h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  <span className="truncate">
                    {isCommunity ? "Live battle · everyone can see" : "Private · only you can see"}
                  </span>
                </p>
              </div>

              {/* Mode toggle — Loner ↔ Community. Switch label states what tapping will DO. */}
              {age.savage && (
                <button
                  type="button"
                  onClick={requestSwitch}
                  disabled={setMode.isPending || !isReady}
                  role="switch"
                  aria-checked={isCommunity}
                  aria-label={toggleAriaLabel(mode)}
                  className={`group flex h-8 shrink-0 items-center justify-center gap-1 rounded-full border px-2 text-[0.7rem] font-bold uppercase transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 sm:h-9 sm:px-3 sm:text-xs ${
                    isCommunity
                      ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-100 shadow-[0_0_24px_-6px_rgba(34,211,238,0.6)] hover:bg-cyan-500/25"
                      : "border-primary/40 bg-primary/10 text-primary shadow-[0_0_24px_-6px_oklch(0.7_0.2_25/0.6)] hover:bg-primary/20"
                  }`}
                >
                  {isCommunity ? (
                    <Users className="h-3.5 w-3.5 text-cyan-300" />
                  ) : (
                    <MessageCircle className="h-3.5 w-3.5 text-primary" />
                  )}
                  <span className="whitespace-nowrap leading-tight">
                    {setMode.isPending ? "Saving…" : isCommunity ? "Ask OG B0T" : "0G F0RUM"}
                  </span>
                </button>
              )}
            </header>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col">
            {!isReady ? (
              <div
                role="status"
                aria-live="polite"
                aria-label="Loading your messenger preferences"
                className="flex h-full flex-col gap-3 p-4 sm:p-6"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading your messenger…
                </div>
                <Skeleton className="h-16 w-3/4 rounded-2xl" />
                <Skeleton className="ml-auto h-12 w-2/3 rounded-2xl" />
                <Skeleton className="h-20 w-5/6 rounded-2xl" />
                <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
                <div className="mt-auto">
                  <Skeleton className="h-12 w-full rounded-full" />
                </div>
              </div>
            ) : isCommunity ? (
              <CommunityRoom onLeave={requestSwitch} />
            ) : (
              <OgChat showHeader showQuickStarts ask={asked} showHistory={history} />
            )}
            {setMode.isPending && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
              >
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-card/90 px-3 py-1 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-muted-foreground shadow-lg backdrop-blur">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving mode…
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <MessengerWelcomeDialog
        open={greetOpen}
        displayName={
          (user?.user_metadata?.display_name as string | undefined) ??
          (user?.user_metadata?.username as string | undefined) ??
          null
        }
        pending={setMode.isPending}
        forum={age.savage}
        onAsk={(text) => goFromGreet("loner", () => setAsked({ text, at: Date.now() }))}
        onForum={() => goFromGreet("community")}
        onDismiss={() => setGreetOpen(false)}
        onHistory={() => goFromGreet("loner", () => setHistory(Date.now()))}
      />
    </DashboardShell>
  );
}
