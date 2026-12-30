// Which sub app (if any) this page is running as, and which pages it may open. Pure, so it's tested
// without a browser; current.ts feeds it the real address, user agent and cookie.
import { MUSIC_APP_LIVE, OG_MUSIC, SUB_APPS, subAppById, type SubApp } from "./registry";

/** The phone apps' web view adds this to the user agent: "OGSubApp/<id>". */
export const UA_TAG = "OGSubApp/";
/** The preview switch: ?subapp=<id> (remembered in this cookie for the browser session), ?subapp=off. */
export const PREVIEW_PARAM = "subapp";
export const PREVIEW_COOKIE = "og_subapp";

export type SubAppSignals = {
  hostname?: string | null;
  userAgent?: string | null;
  /** document.cookie (or the Cookie header). */
  cookie?: string | null;
  /** location.search, e.g. "?subapp=roast-tracks". */
  search?: string | null;
};

function cookieValue(cookie: string | null | undefined, name: string): string | null {
  for (const part of (cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k !== name) continue;
    try {
      return decodeURIComponent(v.join("="));
    } catch {
      return null; // a damaged cookie is no preview, not a broken page
    }
  }
  return null;
}

/** The preview switch in the address: an id, "off", or null when there's none. */
export function previewParam(search: string | null | undefined): string | null {
  try {
    return new URLSearchParams(search ?? "").get(PREVIEW_PARAM);
  } catch {
    return null;
  }
}

/** The app to run: itself, or the one it was merged into (Diss Tracks opens Di55 TRACKZ). Pure. */
export function resolveMerged(app: SubApp | null): SubApp | null {
  return app?.mergedInto ? (subAppById(app.mergedInto) ?? app) : app;
}

/** The sub app these signals point to, or null for OG B0T itself. */
export function detectSubApp(s: SubAppSignals): SubApp | null {
  return resolveMerged(findSubApp(s));
}

function findSubApp(s: SubAppSignals): SubApp | null {
  const host = (s.hostname ?? "").toLowerCase();
  const byHost = SUB_APPS.find((a) => a.host === host);
  if (byHost) return byHost;
  const ua = s.userAgent ?? "";
  const at = ua.indexOf(UA_TAG);
  if (at >= 0) {
    const id = ua.slice(at + UA_TAG.length).split(/[\s;/)]/)[0];
    const app = subAppById(id);
    if (app) return app;
  }
  const preview = previewParam(s.search);
  if (preview === "off") return null;
  return subAppById(preview) ?? subAppById(cookieValue(s.cookie, PREVIEW_COOKIE));
}

/** Whether the sub app may open this page (else it goes to its home). Pure. */
export function subAppAllows(app: SubApp, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return app.pages.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p));
}

/** Styles this app offers (Diss Tracks never offers Nasheed). Pure. */
export function subAppStyles<T extends string>(app: SubApp | null, styles: readonly T[]): T[] {
  if (!app?.features.noNasheed) return [...styles];
  return styles.filter((s) => !/^nasheed$/i.test(s.trim()));
}

/**
 * The main website's music hub lives on music.ogbot.co.uk (the Boss, 2026-12-16): opening /library on
 * ogbot.co.uk goes there, like the signals have their own address. Never in the phone app (it stays on
 * the main site) and never before the address is connected. Pure: the address to go to, or null.
 */
export function musicAppRedirect(
  s: { hostname?: string | null; pathname: string; search?: string | null; native: boolean },
  live: boolean = MUSIC_APP_LIVE,
): string | null {
  const host = (s.hostname ?? "").toLowerCase();
  if (!live || s.native || (host !== "ogbot.co.uk" && host !== "www.ogbot.co.uk")) return null;
  if (s.pathname !== "/library" && !s.pathname.startsWith("/library/")) return null;
  return `https://${OG_MUSIC.host}${s.pathname}${s.search ?? ""}`;
}

/**
 * A main-look sub app (features.mainShell, Di55 TRACKZ) on its own address: a page it doesn't have (Home,
 * OG B0T, Earnings...) opens on ogbot.co.uk, like moving between OG B0T's modules. Its "/" and previews
 * stay inside. Pure: the address to go to, or null.
 */
export function mainSiteRedirect(
  app: SubApp,
  s: { hostname?: string | null; pathname: string; search?: string | null; native?: boolean },
): string | null {
  // The phone app is only this app: the rest of OG B0T isn't in it, and signing in is per address.
  if (s.native) return null;
  const path = s.pathname.replace(/\/+$/, "") || "/";
  if (!app.features.mainShell || path === "/") return null;
  // Its own address, or that of an app merged into it (roasttracks.ogbot.co.uk).
  const host = (s.hostname ?? "").toLowerCase();
  if (!SUB_APPS.some((a) => a.host === host && resolveMerged(a) === app)) return null;
  return `https://ogbot.co.uk${path}${s.search ?? ""}`;
}
