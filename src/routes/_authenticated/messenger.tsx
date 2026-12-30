import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { OgChat } from "@/components/messenger/OgChat";
import { CommunityRoom } from "@/components/messenger/CommunityRoom";

import { Skeleton } from "@/components/ui/skeleton";
import { useFoulMouth } from "@/hooks/use-foul-mouth";
import { useFillViewport } from "@/hooks/use-fill-viewport";
import { useAuth } from "@/hooks/use-auth";
import {
  modeHeading,
  readMessengerSearch,
  searchFor,
  sideFor,
  type MessengerMode,
} from "@/lib/messenger-mode-labels";
import { SideToggle } from "@/components/messenger/SideToggle";
import { MessengerWelcomeDialog } from "@/components/messenger/MessengerWelcomeDialog";

import { ogBotLogo } from "@/assets/ogbot-logo";
import { Capacitor } from "@capacitor/core";
import { useSubApp } from "@/sub-apps/current";
import { useRole } from "@/hooks/use-role";
import { useAge, useSavagePass } from "@/hooks/use-age";
import { useFirstSteps } from "@/hooks/use-first-steps";
import { isNewMember } from "@/lib/call-name";

export const Route = createFileRoute("/_authenticated/messenger")({
  component: MessengerPage,
  validateSearch: readMessengerSearch,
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

const startKey = (uid: string) => `og:ask-start:${uid}`;
function startSeen(uid: string): boolean {
  try {
    return !!localStorage.getItem(startKey(uid));
  } catch {
    return false;
  }
}
function markStartSeen(uid: string) {
  try {
    localStorage.setItem(startKey(uid), "1");
  } catch {
    /* private mode: once a visit */
  }
}

function MessengerPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useAuth();
  // The 0G F0RUM room swears: 18+ on the website only (age-mode.ts). Everyone else cusses OG B0T one to one.
  const age = useAge();
  const pass = useSavagePass(age.savage);
  const isReady = !!user && age.ready;
  const mode = sideFor(search, { adult: age.savage, app: Capacitor.isNativePlatform() });
  const isCommunity = mode === "community";
  const forumApp = useSubApp()?.id === "og-forum";
  const { foulMouth: foulChoice } = useFoulMouth();
  const { isVip, isDev } = useRole();
  // The red foul-mouth look only when the member really has it (the server's rule).
  const foulMouth = age.savage && (isVip || isDev || pass) && foulChoice;
  const { settled } = useFirstSteps();
  // Inside OG BOT Messenger's Forum tab this page is one tab of another app: an arrow to the site's home page would put
  // the whole website in that tab. Known only in the browser, so the first paint matches the server's.
  const [framed, setFramed] = useState(false);
  useEffect(() => setFramed(window.self !== window.top), []);
  // "wait" until it's known whether the start screen opens.
  const [greet, setGreet] = useState<"wait" | "open" | "done">("wait");
  const greeted = useRef(false);
  // A question from the start screen, sent once by the Ask OG B0T chat when it's on the page.
  const [history, setHistory] = useState(0);
  const [asked, setAsked] = useState<{ text: string; at: number } | null>(null);

  // "Ask me anything", with things to do: a new member's first time here, whichever side opens, and the first time
  // anyone goes private on a visit. Never on top of the "18 or over?" or name question.
  useEffect(() => {
    if (!isReady || !settled || !user) return;
    const show = !greeted.current && (!isCommunity || (isNewMember(user) && !startSeen(user.id)));
    if (show) {
      greeted.current = true;
      markStartSeen(user.id);
      setGreet("open");
    } else setGreet((g) => (g === "wait" ? "done" : g));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a refreshed sign-in is still the same visit
  }, [isReady, settled, isCommunity, user?.id]);

  // The 0G F0RUM is the Battle Zone on its own: the whole screen, none of the site's menus around it (the Boss, 2026-12-29).
  const room = isCommunity && isReady;

  // Stepping into the 0G F0RUM is what starts the background soundtrack.
  useEffect(() => {
    if (!room || greet !== "done") return;
    window.dispatchEvent(new Event("og:background-music-enter-battle"));
  }, [room, greet]);

  // Replaces the address, so Back leaves the messenger instead of flipping the toggle.
  function pick(next: MessengerMode) {
    setGreet("done");
    void navigate({ to: "/messenger", search: searchFor(next), replace: true });
  }

  // The room covers the site's menus, so its arrow goes back to them. The forum's own app has no home page.
  function leaveRoom() {
    if (forumApp) pick("loner");
    else void navigate({ to: "/" });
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
        className={`relative -mx-4 -mt-5 -mb-[calc(env(safe-area-inset-bottom)+72px+1.25rem)] flex flex-col overflow-hidden font-sans sm:-mx-6 sm:-mt-8 sm:-mb-[calc(env(safe-area-inset-bottom)+72px+2rem)] md:-mb-8 lg:-mx-8 lg:-mt-10 lg:-mb-10 ${kbPin || room ? "safe-top safe-bottom safe-x bg-black" : ""} ${foulMouth ? "hell-aura" : ""}`}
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
          {isReady && age.savage ? (
            <>
              <h1 className="sr-only">{modeHeading(mode)}</h1>
              {/* In OG BOT Messenger's Forum tab, Private would open a second OG B0T beside the app's own Chat (the Boss, 2026-12-30). */}
              {!(framed && isCommunity) && <SideToggle mode={mode} onPick={pick} />}
            </>
          ) : (
            <header className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 border-b border-border/60 bg-gradient-to-r from-primary/15 via-card/90 to-card/80 px-2.5 py-1.5 backdrop-blur-xl sm:gap-3 sm:px-4 sm:py-2">
              <img
                src={ogBotLogo.small}
                alt="OG B0T"
                className="h-8 w-8 rounded-full object-cover ring-1 ring-primary/60 sm:h-9 sm:w-9"
              />
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold leading-tight sm:text-base">
                  {modeHeading(mode)}
                </h1>
                <p className="truncate text-xs font-medium text-emerald-400">
                  Private · only you can see
                </p>
              </div>
            </header>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col">
            {!isReady ? (
              <div
                role="status"
                aria-live="polite"
                aria-label="Loading your chat"
                className="flex h-full flex-col gap-3 p-4 sm:p-6"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading your chat…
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
              <CommunityRoom onLeave={framed && !forumApp ? undefined : leaveRoom} />
            ) : (
              <OgChat showHeader showQuickStarts ask={asked} showHistory={history} />
            )}
          </div>
        </div>
      </div>

      <MessengerWelcomeDialog
        open={greet === "open"}
        displayName={
          (user?.user_metadata?.display_name as string | undefined) ??
          (user?.user_metadata?.username as string | undefined) ??
          null
        }
        forum={age.savage}
        onAsk={(text) => {
          pick("loner");
          setAsked({ text, at: Date.now() });
        }}
        onForum={() => pick("community")}
        onDismiss={() => setGreet("done")}
        onHistory={() => {
          pick("loner");
          setHistory(Date.now());
        }}
      />
    </DashboardShell>
  );
}
