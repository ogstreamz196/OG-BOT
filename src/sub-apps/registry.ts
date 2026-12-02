// SUB APPS (the Boss, 2026-12-02): standalone apps made from parts of OG B0T, each with its own store
// listing (Google Play, App Store) and its own web address (<subdomain>.ogbot.co.uk). The native apps,
// store listings and set-up notes live in SUB-APPS/<id>/ at the top of the repo; this file is the web
// side's list of them. Each app's SUB-APPS/<id>/app.json must match its entry here
// (sub-apps.test.ts checks it).
//
// How a sub app runs: it's the same website in "sub app mode". The site switches into it when
//   - the page is opened on the app's own address (roasttracks.ogbot.co.uk), or
//   - the phone app opens it (its web view adds "OGSubApp/<id>" to the browser's user agent), or
//   - someone previews it with ?subapp=<id> (remembered for the browser session; ?subapp=off ends it).
// In sub app mode only the app's own pages open (everything else goes to its home), the OG B0T
// header, menus and extras are swapped for the app's own, and the app's feature switches apply.
// ogbot.co.uk itself never changes.

export type SubAppId = "roast-tracks";

export type SubApp = {
  id: SubAppId;
  /** The store name (Google Play allows 30 characters). */
  name: string;
  /** The home-screen name (12 characters or fewer). */
  shortName: string;
  /** Its own web address. */
  host: string;
  /** Android package id, and the iOS bundle id (never change either once published). */
  appId: string;
  iosBundleId: string;
  /** The brand colour. */
  accent: string;
  /** One line under the name. */
  tagline: string;
  /** Where it starts: signed out, and signed in. */
  landing: string;
  home: string;
  /** Pages it may open (a path, or a prefix ending in "/"). Everything else goes home. */
  pages: readonly string[];
  /** What's different from OG B0T. */
  features: {
    /** No Nasheed style anywhere. */
    noNasheed: boolean;
    /** PG still insults, just never swears ("insults"); OG B0T's PG is fully clean. */
    pgStyle?: "insults";
  };
  /**
   * RevenueCat public SDK keys for this app's own store listings (they ship inside the app; not
   * secrets). Empty until the app is set up in RevenueCat: in-app purchases stay off until then.
   */
  revenuecat: { android: string; ios: string };
};

export const ROAST_TRACKS: SubApp = {
  id: "roast-tracks",
  name: "OG B0T Roast Tracks",
  shortName: "Roast Tracks",
  host: "roasttracks.ogbot.co.uk",
  appId: "og.bot.roasttracks",
  iosBundleId: "uk.co.ogbot.roasttracks",
  accent: "#ef4444",
  tagline: "AI diss tracks with real vocals",
  landing: "/welcome",
  home: "/library",
  pages: [
    "/welcome",
    "/library",
    "/library/",
    "/track/",
    "/buy-coins",
    "/buy-coins/",
    "/store",
    "/profile",
    "/settings",
    "/change-password",
    "/purchase-history",
    "/terms",
    "/policy",
    "/delete-account",
    "/auth",
    "/auth/",
    "/login",
    "/signin",
    "/sign-in-return",
    "/reset-password",
  ],
  features: { noNasheed: true, pgStyle: "insults" },
  revenuecat: { android: "", ios: "" },
};

export const SUB_APPS: readonly SubApp[] = [ROAST_TRACKS];

export function subAppById(id: string | null | undefined): SubApp | null {
  return SUB_APPS.find((a) => a.id === id) ?? null;
}
