import { Capacitor } from "@capacitor/core";

/**
 * The OG Store shown inside OG BOT Messenger's Android app (/store?app=android in a frame). Messenger wraps a website,
 * so Capacitor can't tell it's a phone app, and it has no Google Play Billing: here the store only shows what
 * O.G CA$H the member already has can buy. It only ever hides things; it unlocks nothing and changes no price.
 */
const KEY = "og-store-view";
const APPS = ["android", "ios"];

/** Whether this page is that view. Kept for a frame's whole visit, never for an ordinary tab. Pure. */
export function storeViewFor(at: { search: string; framed: boolean; kept: boolean }): boolean {
  return APPS.includes(new URLSearchParams(at.search).get("app") ?? "") || (at.framed && at.kept);
}

function detect(): boolean {
  if (typeof window === "undefined") return false;
  const framed = window.self !== window.top;
  try {
    const on = storeViewFor({
      search: window.location.search,
      framed,
      kept: sessionStorage.getItem(KEY) === "1",
    });
    if (on && framed) sessionStorage.setItem(KEY, "1");
    return on;
  } catch {
    // Storage switched off: the address still says so.
    return storeViewFor({ search: window.location.search, framed, kept: false });
  }
}

// Read once, as the page loads, before the router tidies the address.
const on = detect();

export const isStoreView = () => on;

/** Our own phone app, or the store inside Messenger's: store rules decide what's shown. */
export const isPhoneApp = () => on || Capacitor.isNativePlatform();

/** The only members' pages open in the store view; anything else goes back to the store. Pure. */
export function storeViewAllows(pathname: string): boolean {
  return /^\/(store|sports)\/?$/.test(pathname);
}
