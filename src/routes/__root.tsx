import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { LEGACY_CSS_LOADER } from "@/lib/legacy-css-loader";
import { FONTS_CSS, FONTS_LOADER, GUEST_REDIRECT } from "@/lib/fast-start";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Maintenance } from "@/components/Maintenance";
import { claimPendingGuestTracks, useTrackGuestSession } from "@/components/welcome/guest-session";
import { Toaster } from "@/components/ui/sonner";
import { ensureCurrentUserBootstrap } from "@/lib/user-bootstrap.functions";
import { getDeviceId } from "@/lib/device-id";
import { useSiteContentRealtime } from "@/hooks/use-site-content";
import { DisplayPrefsBridge } from "@/hooks/use-display-prefs";
import { AuraBridge } from "@/hooks/use-aura";
import { SingleAudioBridge } from "@/components/SingleAudioBridge";
import { InstallAppPrompt } from "@/components/InstallAppPrompt";
import { VersionDialog } from "@/components/age/VersionDialog";
import { UserActivityArchiver } from "@/hooks/use-user-activity-archiver";
import { PersistentBackgroundMusic } from "@/components/PersistentBackgroundMusic";
import { TrackUnlockReturnHandler } from "@/components/library/TrackUnlockReturnHandler";
import { NativeAppLinkBridge } from "@/components/NativeAppLinkBridge";
import { useRouterState } from "@tanstack/react-router";
import { hasMainShell, useSubAppAfterMount } from "@/sub-apps/current";
import { mainSiteRedirect, musicAppRedirect, subAppAllows } from "@/sub-apps/detect";
import { Capacitor } from "@capacitor/core";
import { RevenueCatBridge } from "@/components/revenuecat/RevenueCatBridge";
import { registerAppServiceWorker } from "@/lib/register-sw";
import { TrackReadyNotifier } from "@/components/TrackReadyNotifier";
import { canonicalFor, SHARE_IMAGE, SITE_URL, siteJsonLd } from "@/lib/seo";
import { onMusicHost } from "@/lib/seo-host";

function NotFoundComponent() {
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-4">
      <div className="text-center">
        <h1 className="font-display text-7xl font-bold text-foreground">404</h1>
        <p className="mt-3 text-muted-foreground">This page doesn't exist.</p>
        <a
          href="/"
          className="mt-6 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Go home
        </a>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">Try again or head home.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
          <a href="/" className="rounded-md border border-border px-4 py-2 text-sm font-medium">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => {
    const pathname = matches[matches.length - 1]?.pathname ?? "/";
    const canonical = canonicalFor(pathname, onMusicHost());
    return {
      meta: [
        { charSet: "utf-8" },
        {
          name: "viewport",
          content:
            "width=device-width, initial-scale=1, maximum-scale=5, viewport-fit=cover, interactive-widget=resizes-content",
        },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
        { name: "theme-color", content: "#0a0a0a" },
        { name: "format-detection", content: "telephone=no" },
        { title: "OG B0T — AI Songs, Foul-Mouth Diss Tracks & 0G F0RUM" },
        {
          name: "description",
          content:
            "Type an idea and OG B0T cooks a full song with real vocals, cover art and foul-mouth diss tracks if you want them. Battle the bot, earn O.G CA$H, PRO on us.",
        },
        { name: "author", content: "OG Streamz" },
        { property: "og:site_name", content: "OG Streamz" },
        {
          property: "og:title",
          content: "OG B0T — AI Songs, Foul-Mouth Diss Tracks & 0G F0RUM",
        },
        {
          property: "og:description",
          content:
            "Type an idea and OG B0T cooks a full song with real vocals, cover art and foul-mouth diss tracks if you want them. Battle the bot, earn O.G CA$H, PRO on us.",
        },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonical ?? `${SITE_URL}${pathname}` },
        { property: "og:locale", content: "en_GB" },
        { property: "og:image", content: SHARE_IMAGE },
        { property: "og:image:alt", content: "OG B0T" },
        { name: "twitter:image", content: SHARE_IMAGE },
        { name: "application-name", content: "OG B0T" },
        { name: "apple-mobile-web-app-title", content: "OG B0T" },
        {
          name: "robots",
          content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
        },
        { name: "twitter:card", content: "summary_large_image" },
        {
          name: "twitter:title",
          content: "OG B0T — AI Songs, Foul-Mouth Diss Tracks & 0G F0RUM",
        },
        {
          name: "twitter:description",
          content:
            "Type an idea and OG B0T cooks a full song with real vocals, cover art and foul-mouth diss tracks if you want them. Battle the bot, earn O.G CA$H, PRO on us.",
        },
        {
          name: "google-site-verification",
          content: "R34IxND5szTYrevWfX0gTnIvDi64kPx6wI0XCNM08YE",
        },
        {
          name: "google-site-verification",
          content: "jcOUtu2HmnDrm342xpOH0HCa_BG9l1Cw6Dcb6CprIsI",
        },
      ],
      links: [
        ...(canonical ? [{ rel: "canonical", href: canonical }] : []),
        { rel: "alternate", type: "text/plain", href: "/llms.txt", title: "LLM summary" },
        { rel: "sitemap", type: "application/xml", href: "/sitemap.xml" },
        { rel: "stylesheet", href: appCss },
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "icon", type: "image/png", href: "/favicon.png" },
        { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        // Warm the image origin used for song cover thumbnails so they decode
        // without stalling the animated hero on first paint.
        {
          rel: "preconnect",
          href: "https://khjoyiqxupykicqnvhlc.supabase.co",
          crossOrigin: "anonymous",
        },
        { rel: "dns-prefetch", href: "https://khjoyiqxupykicqnvhlc.supabase.co" },
        // High-priority preload of the Google Fonts CSS so @font-face entries
        // are discovered before any text paints (cuts FOUT/FOIT noticeably).
        // Fetched early but applied by FONTS_LOADER (scripts below), so it never holds up the first paint.
        { rel: "preload", as: "style", href: FONTS_CSS },

        // Preload the most critical glyph subsets (Latin woff2) so the display
        // and body faces are ready on first paint. crossOrigin is required for
        // font preloads to match the <link rel="stylesheet"> fetch.
        {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: "https://fonts.gstatic.com/s/lilitaone/v17/i7dPIFZ9Zz-WBtRtedDbYEF8RXi4EwQ.woff2",
          crossOrigin: "anonymous",
        },
      ],
      scripts: [
        // Styles for older TVs, car screens and phones (no CSS layers).
        { children: LEGACY_CSS_LOADER },
        { children: FONTS_LOADER },
        ...siteJsonLd(
          "Type an idea and OG B0T cooks a full song with real vocals, cover art and foul-mouth diss tracks if you want them. Battle the bot, earn O.G CA$H, PRO on us.",
        ).map((data) => ({ type: "application/ld+json", children: JSON.stringify(data) })),
      ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const HC_BOOT = `(function(){try{var v=localStorage.getItem('og:high-contrast');if(v==='1')document.documentElement.classList.add('hc');}catch(e){}})();`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className="dark">
      <head>
        {/* First in the head, before any stylesheet (a script after a stylesheet waits for it to download):
            signed-out visitors at "/" go straight to the server-rendered /welcome (fast-start.ts). */}
        <script dangerouslySetInnerHTML={{ __html: GUEST_REDIRECT }} />
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: HC_BOOT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  // A sub app (SUB-APPS, e.g. Diss Tracks) only opens its own pages; anything else shows nothing
  // and goes to its start page. In the browser only: on the server it's always OG B0T.
  const subApp = useSubAppAfterMount();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const blocked = !!subApp && !subAppAllows(subApp, pathname);
  useEffect(() => {
    if (!blocked || !subApp) return;
    const out = mainSiteRedirect(subApp, {
      hostname: window.location.hostname,
      pathname,
      search: window.location.search,
      native: Capacitor.isNativePlatform(),
    });
    if (out) window.location.assign(out);
    else void router.navigate({ href: subApp.landing, replace: true });
  }, [blocked, subApp, router]);
  // ogbot.co.uk's music hub opens on music.ogbot.co.uk (website only, once that address is live), but
  // only for visitors: a sign-in belongs to one address, so sending a member there signed them out
  // (found 2026-12-27: every Google sign-in landed on the Music site's front page, signed out).
  useEffect(() => {
    if (subApp) return;
    const to = musicAppRedirect({
      hostname: window.location.hostname,
      pathname,
      search: window.location.search,
      native: Capacitor.isNativePlatform(),
    });
    if (!to) return;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!data.session) window.location.replace(to);
      })
      .catch(() => {});
  }, [subApp, pathname]);
  const bootstrapUser = useServerFn(ensureCurrentUserBootstrap);
  useTrackGuestSession();

  useEffect(() => {
    registerAppServiceWorker();
  }, []);

  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active || !data.user || data.user.is_anonymous) return;
      // Tracks made as a guest on this device move into the real account.
      void claimPendingGuestTracks(queryClient);
      try {
        const result = await bootstrapUser({ data: { deviceId: getDeviceId() ?? undefined } });
        if (
          result.ensuredBossRole ||
          result.ensuredUserRole ||
          result.ensuredProfile ||
          result.welcomeCoinsGranted
        ) {
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ["user-role", data.user.id] }),
            queryClient.invalidateQueries({ queryKey: ["profile", data.user.id] }),
          ]);
          router.invalidate();
        }

        // Claim a pending referral UUID or OG Leader code captured before sign-in.
        try {
          const pending =
            typeof window !== "undefined" ? localStorage.getItem("og_pending_ref") : null;
          if (pending) {
            let referrerId = pending;
            if (!/^[0-9a-f-]{36}$/i.test(pending)) {
              const { data: lookup, error: lookupError } = await supabase.rpc(
                "lookup_referrer_by_code",
                { p_code: pending.toUpperCase() },
              );
              if (lookupError) throw lookupError;
              const result = lookup as { found?: boolean; referrer_id?: string } | null;
              if (!result?.found || !result.referrer_id) throw new Error("Referral code not found");
              referrerId = result.referrer_id;
            }
            if (referrerId === data.user.id) {
              localStorage.removeItem("og_pending_ref");
              return;
            }
            const { data: claimed, error } = await supabase.rpc("claim_referral", {
              p_referrer: referrerId,
            });
            if (error) throw error;
            if (claimed === true) {
              queryClient.invalidateQueries({ queryKey: ["referral-summary"] });
            }
            localStorage.removeItem("og_pending_ref");
          }
        } catch (error) {
          // Keep the pending referral so a temporary network failure can retry.
          console.warn("pending referral claim failed", error);
        }
      } catch (error) {
        console.error("user bootstrap failed", error);
      }
    };

    bootstrap();
    // Also run right after an in-page sign-in / sign-up (no reload happens),
    // so welcome coins and pending referrals are claimed immediately.
    // Supabase also sends SIGNED_IN every time the tab comes back into view;
    // only a different account counts.
    let lastUid: string | null | undefined;
    void supabase.auth.getSession().then(({ data }) => {
      if (lastUid === undefined) lastUid = data.session?.user.id ?? null;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user.id ?? null;
      const changed = uid !== lastUid;
      lastUid = uid;
      if (event === "SIGNED_IN" && changed) setTimeout(() => void bootstrap(), 0);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [bootstrapUser, queryClient, router]);

  useEffect(() => {
    // Refresh everything only when the account really changed (sign in, sign
    // out, switch, profile update), not on the SIGNED_IN that Supabase sends
    // each time the tab is shown again.
    let lastUid: string | null | undefined;
    void supabase.auth.getSession().then(({ data }) => {
      if (lastUid === undefined) lastUid = data.session?.user.id ?? null;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user.id ?? null;
      const changed = uid !== lastUid;
      lastUid = uid;
      if (event === "SIGNED_IN" && !changed) return;
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  // Global copy / right-click block (anti-scrape; lyrics protection).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const blockContext = (e: MouseEvent) => e.preventDefault();
    const blockCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Allow copying inside inputs the user typed in (form fields) but block
      // page text copy. The Library lyrics textarea adds its own onCopy block.
      if (target && target.tagName === "INPUT") return;
      e.preventDefault();
    };
    document.addEventListener("contextmenu", blockContext);
    document.addEventListener("copy", blockCopy);
    document.addEventListener("cut", blockCopy);
    return () => {
      document.removeEventListener("contextmenu", blockContext);
      document.removeEventListener("copy", blockCopy);
      document.removeEventListener("cut", blockCopy);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RevenueCatBridge>
          <SiteContentRealtimeBridge />
          <DisplayPrefsBridge />
          <AuraBridge />
          <SingleAudioBridge />
          {/* The live stream page (/live) stays clean: no music or install prompt on the stream. */}
          {(subApp && !hasMainShell(subApp)) || pathname === "/live" ? null : (
            <PersistentBackgroundMusic />
          )}
          <TrackUnlockReturnHandler />
          <UserActivityArchiver />
          <NativeAppLinkBridge />
          {(subApp && !hasMainShell(subApp)) || pathname === "/live" ? null : <InstallAppPrompt />}
          {subApp ? null : <VersionDialog pathname={pathname} />}
          {blocked ? null : (
            <Maintenance>
              <Outlet />
            </Maintenance>
          )}
          <TrackReadyNotifier />
          <Toaster position="top-center" offset={72} />
        </RevenueCatBridge>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function SiteContentRealtimeBridge() {
  useSiteContentRealtime();
  return null;
}
