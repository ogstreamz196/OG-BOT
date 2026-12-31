import { Capacitor } from "@capacitor/core";

/**
 * Our pages shown in a frame inside OG BOT Messenger's Android app (?app=android). Messenger wraps a website, so
 * Capacitor can't tell it's a phone app, and it has no Google Play Billing: money sales hide themselves.
 * Opened on /store it's the store (what O.G CA$H the member already has can buy); opened on /messenger or /bots it's
 * that page. It only ever hides things; it unlocks nothing and changes no price.
 */
const NAME = "og-app-frame:";
const APPS = ["android", "ios"];
const PAGES = ["/store", "/messenger", "/bots"] as const;
export type AppFrame = (typeof PAGES)[number];

const pageOf = (pathname: string) =>
  PAGES.find((p) => p === pathname.replace(/\/+$/, "")) ?? ("/store" as const);

/**
 * The page this frame was opened for, or null on the ordinary website. Remembered in the frame's own name: session
 * storage is shared by every frame in a tab, so the Store took over the 0G F0RUM's frame (2026-12-31). Pure.
 */
export function appFrameFor(at: {
  search: string;
  pathname: string;
  framed: boolean;
  name: string;
}): AppFrame | null {
  if (APPS.includes(new URLSearchParams(at.search).get("app") ?? "")) return pageOf(at.pathname);
  return at.framed && at.name.startsWith(NAME) ? pageOf(at.name.slice(NAME.length)) : null;
}

function detect(): AppFrame | null {
  if (typeof window === "undefined") return null;
  const framed = window.self !== window.top;
  const { search, pathname } = window.location;
  const page = appFrameFor({ search, pathname, framed, name: window.name });
  if (page && framed) window.name = NAME + page;
  return page;
}

// Read once, as the page loads, before the router tidies the address.
const frame = detect();

export const appFrame = () => frame;
export const isStoreView = () => frame === "/store";

/** Our own phone app, or a frame inside Messenger's: store rules decide what's shown. */
export const isPhoneApp = () => frame !== null || Capacitor.isNativePlatform();

/** Where a members' page goes instead inside such a frame, or null when it may open. Pure. */
export function appFrameRedirect(page: AppFrame | null, pathname: string): AppFrame | null {
  if (!page) return null;
  const at = pathname.replace(/\/+$/, "");
  return at === page || (page === "/store" && at === "/sports") ? null : page;
}
