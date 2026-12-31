import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Maintenance } from "@/components/Maintenance";
import { AppShell } from "@/components/layout/AppShell";
import { SignInTracker } from "@/components/auth/SignInTracker";
import { TrackReadyListener } from "@/components/library/TrackReadyListener";
import { RoyaltyCelebration } from "@/components/celebration/RoyaltyCelebration";
import { hasMainShell, useSubApp } from "@/sub-apps/current";
import { SubAppShell } from "@/sub-apps/SubAppShell";
import { AgeDialog } from "@/components/age/AgeDialog";
import { TooYoung } from "@/components/age/TooYoung";
import { useAge } from "@/hooks/use-age";
import { appFrame, appFrameRedirect, isStoreView } from "@/lib/store-view";

// Floating OG Bot widget removed site-wide. The full chat lives on /messenger.
// Sign-in telemetry is intentionally limited to account ID and timestamp.

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  // Members' pages stay out of search. The bare address doesn't say so: links to it count for /welcome, its canonical.
  head: ({ matches }) =>
    (matches[matches.length - 1]?.pathname ?? "/") === "/"
      ? {}
      : { meta: [{ name: "robots", content: "noindex, nofollow" }] },
  // Shown (also in the server's first HTML) while the app starts and checks the
  // sign-in, instead of a blank background on slow phones.
  pendingComponent: () => (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-dvh place-items-center bg-background text-muted-foreground"
    >
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin" />
        <span className="text-sm font-semibold tracking-wide">Loading OG B0T…</span>
      </div>
    </div>
  ),
  beforeLoad: async ({ location }: { location: { pathname: string } }) => {
    // The saved session (no network call): this runs on every navigation and
    // link hover. Every server function still verifies the token itself.
    const { data, error } = await supabase.auth.getSession();
    const user = data.session?.user;
    // Guest (anonymous) sessions stay on the landing page's guest studio.
    if (error || !user || user.is_anonymous) throw redirect({ to: "/welcome" });
    // A frame inside Messenger's Android app stays on the page it was opened for (store-view.ts).
    const back = appFrameRedirect(appFrame(), location.pathname);
    if (back) throw redirect({ to: back });
    return { user };
  },
  component: function AuthedLayout() {
    const { user } = Route.useRouteContext();
    // A sub app (SUB-APPS, e.g. Diss Tracks) gets its own header and tabs around the same pages.
    // Di55 TRACKZ (features.mainShell) keeps the main site's own frame, so it looks exactly like ogbot.co.uk.
    const subApp = useSubApp();
    const { band } = useAge();
    if (band === "child") return <TooYoung />;
    if (isStoreView())
      return (
        <main className="min-h-dvh bg-background">
          <AgeDialog auto />
          <Maintenance frame>
            <Outlet />
          </Maintenance>
        </main>
      );
    if (subApp && !hasMainShell(subApp))
      return (
        <SubAppShell app={subApp}>
          <AgeDialog auto />
          <TrackReadyListener userId={user.id} />
          <Maintenance frame>
            <Outlet />
          </Maintenance>
        </SubAppShell>
      );
    return (
      <AppShell>
        <AgeDialog auto />
        <SignInTracker userId={user.id} />
        <RoyaltyCelebration userId={user.id} />
        <TrackReadyListener userId={user.id} />
        <Maintenance frame>
          <Outlet />
        </Maintenance>
      </AppShell>
    );
  },
});
