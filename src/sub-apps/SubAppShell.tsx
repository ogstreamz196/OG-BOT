// The signed-in frame of a sub app (Roast Tracks): its own header and tabs instead of OG B0T's
// sidebar, menus, Telegram and PRO prompts. The pages inside are OG B0T's own (the Music hub).
import { useEffect, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Coins, LogOut, Music2, UserRound } from "lucide-react";
import { CoinBalance } from "@/components/dashboard/CoinBalance";
import { UsernamePrompt } from "@/components/auth/UsernamePrompt";
import { RecoveryEmailPrompt } from "@/components/auth/RecoveryEmailPrompt";
import { GlobalMiniPlayer } from "@/components/GlobalMiniPlayer";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import type { SubApp } from "./registry";
import { SubAppBackdrop, SubAppMark } from "./SubAppTheme";

export { SubAppMark };

const TABS = [
  { to: "/library", label: "Create", icon: Music2 },
  { to: "/store", label: "Coins", icon: Coins },
  { to: "/profile", label: "Account", icon: UserRound },
] as const;

/** The tab title and the phone's status-bar colour for the app. */
export function useSubAppHead(app: SubApp) {
  useEffect(() => {
    document.title = app.name;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#0a0a0a");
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
      <SubAppBackdrop />
      <header className="safe-top sticky top-0 z-30 border-b border-white/10 bg-background/60 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:h-16">
          <Link to="/library" aria-label={`${app.name} home`}>
            <SubAppMark app={app} />
          </Link>
          <div className="flex items-center gap-2">
            <CoinBalance />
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
      <GlobalMiniPlayer />
      <nav
        aria-label={app.shortName}
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-background/75 backdrop-blur-xl"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          {TABS.map((t) => {
            const on = pathname === t.to || pathname.startsWith(`${t.to}/`);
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
                <t.icon className="h-5 w-5" />
                {t.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
