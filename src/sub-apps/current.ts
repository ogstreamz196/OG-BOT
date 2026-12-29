// The sub app this browser is running as (the client side of detect.ts). The pages that change in
// sub app mode (the welcome page and the signed-in area) render only in the browser, so the server
// never needs to know: on the server this is always null and OG B0T renders as before.
import { useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { detectSubApp, PREVIEW_COOKIE, previewParam } from "./detect";
import type { SubApp } from "./registry";

/** The current sub app, or null (always null on the server). Also keeps the preview cookie. */
export function currentSubApp(): SubApp | null {
  if (typeof window === "undefined") return null;
  const search = window.location.search;
  const preview = previewParam(search);
  // ?subapp=<id> starts a preview for this browser session; ?subapp=off ends it.
  try {
    if (preview === "off") document.cookie = `${PREVIEW_COOKIE}=; path=/; max-age=0; samesite=lax`;
    else if (preview)
      document.cookie = `${PREVIEW_COOKIE}=${encodeURIComponent(preview)}; path=/; samesite=lax`;
  } catch {
    /* cookies blocked: the preview lasts for this page only */
  }
  return detectSubApp({
    hostname: window.location.hostname,
    userAgent: navigator.userAgent,
    cookie: (() => {
      try {
        return document.cookie;
      } catch {
        return "";
      }
    })(),
    search,
  });
}

/**
 * Whether the app wears the main site's frame (features.mainShell). Its phone app never does: that frame
 * links to the rest of OG B0T, so it gets the app's own header and tabs.
 */
export function hasMainShell(app: SubApp): boolean {
  return !!app.features.mainShell && !Capacitor.isNativePlatform();
}

/** Whether the phone app's clean-only rule applies: every phone app but the 0G F0RUM's (features.sitePersona). */
export function cleanOnlyApp(): boolean {
  return Capacitor.isNativePlatform() && !currentSubApp()?.features.sitePersona;
}

/** The current sub app for a component (it doesn't change while the page is open). */
export function useSubApp(): SubApp | null {
  return useMemo(() => currentSubApp(), []);
}

/**
 * The same, for parts that also render on the server (the root): null for the first render, so it
 * matches the server's HTML, then the sub app once the page has loaded.
 */
export function useSubAppAfterMount(): SubApp | null {
  const [app, setApp] = useState<SubApp | null>(null);
  useEffect(() => setApp(currentSubApp()), []);
  return app;
}
