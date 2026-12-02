// Which sub app (if any) this page is running as, and which pages it may open. Pure, so it's tested
// without a browser; current.ts feeds it the real address, user agent and cookie.
import { SUB_APPS, subAppById, type SubApp } from "./registry";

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
    if (k === name) return decodeURIComponent(v.join("="));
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

/** The sub app these signals point to, or null for OG B0T itself. */
export function detectSubApp(s: SubAppSignals): SubApp | null {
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

/** Styles this app offers (Roast Tracks never offers Nasheed). Pure. */
export function subAppStyles<T extends string>(app: SubApp | null, styles: readonly T[]): T[] {
  if (!app?.features.noNasheed) return [...styles];
  return styles.filter((s) => !/^nasheed$/i.test(s.trim()));
}
