// The signed-in frame of a sub app (Roast Tracks, OG Signals): its own header and tabs instead of OG
// B0T's sidebar, menus, Telegram and PRO prompts. The pages inside are OG B0T's own.
import { useEffect, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Coins,
  Copy,
  LineChart,
  LogOut,
  Music2,
  Swords,
  Trophy,
  UserRound,
} from "lucide-react";
import { CoinBalance } from "@/components/dashboard/CoinBalance";
import { ConnectCodeChip } from "@/components/copier/ConnectCode";
import { UsernamePrompt } from "@/components/auth/UsernamePrompt";
import { RecoveryEmailPrompt } from "@/components/auth/RecoveryEmailPrompt";
import { GlobalMiniPlayer } from "@/components/GlobalMiniPlayer";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import type { SubApp, SubAppTab } from "./registry";
import { SubAppBackdrop, SubAppMark } from "./SubAppTheme";

export { SubAppMark };

const TAB_ICONS: Record<SubAppTab["icon"], typeof Music2> = {
  music: Music2,
  coins: Coins,
  account: UserRound,
  signals: LineChart,
  copier: Bot,
  copy: Copy,
  results: Trophy,
  forum: Swords,
};

/**
 * The tab title, the phone's status-bar colour, and the app's own installable web app (its manifest
 * and home-screen name) for the app.
 */
export function useSubAppHead(app: SubApp) {
  useEffect(() => {
    document.title = app.name;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#0a0a0a");
    const iconFolder =
      app.id === "og-music"
        ? "music"
        : app.id === "og-signals"
          ? "signals"
          : app.id === "og-forum"
            ? "forum"
            : app.id === "battle-zone"
              ? "battle-zone"
              : null;
    const iconLinks = iconFolder
      ? (["icon", "apple-touch-icon"] as const).flatMap((rel) => {
          const link = document.querySelector(`link[rel="${rel}"]`);
          if (!link) return [];
          const previous = link.getAttribute("href");
          const next = `/icons/${iconFolder}/${rel === "icon" ? "favicon.png" : "apple-touch-icon.png"}`;
          link.setAttribute("href", next);
          return [{ link, previous, next }];
        })
      : [];
    if (app.manifest) {
      document.querySelector('link[rel="manifest"]')?.setAttribute("href", app.manifest);
      for (const name of ["apple-mobile-web-app-title", "application-name"]) {
        let m = document.querySelector(`meta[name="${name}"]`);
        if (!m) {
          m = document.createElement("meta");
          m.setAttribute("name", name);
          document.head.appendChild(m);
        }
        m.setAttribute("content", app.shortName);
      }
    }
    return () => {
      // Do not leave a sub-app icon behind when returning to the main Hub.
      for (const { link, previous, next } of iconLinks) {
        if (link.getAttribute("href") !== next) continue;
        if (previous === null) link.removeAttribute("href");
        else link.setAttribute("href", previous);
      }
    };
  }, [app]);
}

export function SubAppShell({ app, children }: { app: SubApp; children: ReactNode }) {
  useSubAppHead(app);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/welcome", replace: true });
  }

  return (
    <div className="relative flex min-h-dvh w-full flex-col bg-background/80 text-foreground">
      <SubAppBackdrop app={app} />
      <header className="safe-top sticky top-0 z-30 border-b border-white/10 bg-background/60 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:h-16">
          <Link to={app.home} aria-label={`${app.name} home`}>
            <SubAppMark app={app} />
          </Link>
          <div className="flex items-center gap-2">
            {app.id === "og-signals" ? (
              // The live stream page (the Boss, 2026-12-09: "Show live button inside app").
              <Link
                to="/live"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-black uppercase tracking-widest text-primary-foreground shadow"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-primary-foreground" /> Live
              </Link>
            ) : null}
            {app.id === "og-signals" ? <ConnectCodeChip /> : null}
            <CoinBalance topUp={!app.features.ownTracks} />
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>
      <UsernamePrompt />
      <RecoveryEmailPrompt />
      <main className="mx-auto w-full max-w-5xl flex-1 px-0 pb-24 sm:px-4">{children}</main>
      {app.features.miniPlayer ? <GlobalMiniPlayer /> : null}
      <nav
        aria-label={app.shortName}
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-background/75 backdrop-blur-xl"
      >
        <div
          className="mx-auto grid max-w-md"
          style={{ gridTemplateColumns: `repeat(${app.tabs.length}, minmax(0, 1fr))` }}
        >
          {app.tabs.map((t) => {
            const on = pathname === t.to || pathname.startsWith(`${t.to}/`);
            const Icon = TAB_ICONS[t.icon];
            return (
              <Link
                key={t.to}
                to={t.to}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold",
                  on ? "text-foreground" : "text-muted-foreground",
                )}
                style={on ? { color: app.accent } : undefined}
              >
                <Icon className="h-5 w-5" />
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
