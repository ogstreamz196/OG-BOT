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

export type SubAppId = "roast-tracks" | "og-signals" | "og-music" | "og-forum" | "battle-zone";

/** A bottom tab (the icon is a key SubAppShell knows). */
export type SubAppTab = {
  to: string;
  label: string;
  icon: "music" | "coins" | "account" | "signals" | "copier" | "copy" | "results" | "forum";
};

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
  /**
   * Whether it has phone apps (SUB-APPS/<id>/android and ios). false: web only, installed from the
   * browser (the manifest below), like OG Signals (the Boss, 2026-12-04: "Website + installable web app").
   */
  nativeShell: boolean;
  /** false: Android only, no iOS project yet. */
  iosShell?: boolean;
  /** The installable web app's manifest (swapped in on the app's pages), when it has its own. */
  manifest?: string;
  /** The signed-in tabs. */
  tabs: readonly SubAppTab[];
  /** The signed-out page's words. guestCta: the free guest button (Roast Tracks' free track). */
  landingCopy: {
    title: string;
    line: string;
    points: readonly {
      icon: "mic" | "shield" | "share" | "signals" | "copier" | "bell";
      title: string;
      text: string;
    }[];
    guestCta?: string;
    note?: string;
  };
  /** The wallpaper's side art (SubAppTheme). */
  art: "music" | "signals";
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
    /** The music player bar (Roast Tracks). */
    miniPlayer?: boolean;
    /**
     * Copy each account into the OGSTREAMZ hub's database as people sign in or join (hub-move.ts), so
     * members move over by themselves (the Boss, 2026-12-04: "users move over to new database
     * organically and new users on new database").
     */
    hubAccounts?: boolean;
    /**
     * Looks and works exactly like the main site (Di55 TRACKZ, the Boss 2026-12-16: "Make music sub app page
     * replicate main music page. Same with playlist ect"): the main AppShell (sidebar, header, bottom bar,
     * player, background music) and the main create wizard instead of SubAppShell. Links to the rest of
     * OG B0T open on ogbot.co.uk.
     */
    mainShell?: boolean;
    /**
     * Its phone app talks exactly like the site, foul mouth switch included (the 0G F0RUM app, the Boss
     * 2026-12-28: "its the exact same swearing from the site with same foul mouth toggles"). Adults only, by
     * the same birthday check as the site. Google Play bans profanity: not for its store listing as it is.
     */
    sitePersona?: boolean;
    /** Nothing opens until the account says 18 or over (AdultsGate); the server checks it again. */
    adultsOnly?: boolean;
    /**
     * Music about the player themselves and nobody else (Battle Zone): their own name, clean words, private,
     * paid with the O.G CA$H they already have. No community shelf, no beats, no top-up.
     */
    ownTracks?: boolean;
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
  nativeShell: true,
  tabs: [
    { to: "/library", label: "Create", icon: "music" },
    { to: "/store", label: "O.G CA$H", icon: "coins" },
    { to: "/profile", label: "Account", icon: "account" },
  ],
  landingCopy: {
    title: "Diss them in a song",
    line: "Type a name, pick a style, and OG B0T cooks a track they'll never live down.",
    points: [
      {
        icon: "mic",
        title: "Real vocals, full song",
        text: "Say who it's for and what they did. OG B0T writes the bars and sings the whole track.",
      },
      {
        icon: "shield",
        title: "PG or 18+",
        text: "PG still goes for the jugular with savage insults, just no swearing. 18+ has no filter.",
      },
      {
        icon: "share",
        title: "Cover art and a share link",
        text: "Every track gets its own artwork and a link to send to the group chat.",
      },
    ],
    guestCta: "Make a track free",
  },
  art: "music",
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
  features: { noNasheed: true, pgStyle: "insults", miniPlayer: true },
  revenuecat: { android: "", ios: "" },
};

/**
 * OG Signals (the Boss, 2026-12-04: "clone my og signal app and everything into a new app just like og
 * roast music app ... all changes and everything comes from my main project"). OG B0T's signals, copy
 * trading, the OG SIGNAL BOT and PRO on their own address, as a website you can install (no store apps:
 * trading stays off the phone stores, native-policy.ts). Every change to those pages on OG B0T is here too.
 */
export const OG_SIGNALS: SubApp = {
  id: "og-signals",
  name: "OG B0T Signals",
  shortName: "OG Signals",
  host: "signals.ogbot.co.uk",
  // Web only: kept for the day it gets store apps (never reuse them for anything else).
  appId: "og.bot.signals",
  iosBundleId: "uk.co.ogbot.signals",
  accent: "#10b981",
  tagline: "Live gold, forex and Bitcoin signals",
  nativeShell: false,
  manifest: "/manifests/og-signals.webmanifest",
  tabs: [
    // One place for the bot (the Boss, 2026-12-06: "simple and straightforward"): the Bot tab is its remote;
    // the cloud copier (/copy) is linked from there, so it no longer needs a tab of its own.
    { to: "/signals", label: "Signals", icon: "signals" },
    { to: "/copier", label: "Bot", icon: "copier" },
    { to: "/results", label: "Results", icon: "results" },
    { to: "/store", label: "Store", icon: "coins" },
    { to: "/profile", label: "Account", icon: "account" },
  ],
  landingCopy: {
    title: "Trade with the signals",
    line: "Every signal with its entry, stop loss and take profit, and a bot that copies them to your MetaTrader 5.",
    points: [
      {
        icon: "signals",
        title: "Live signals",
        text: "Gold, forex and Bitcoin, each with its entry, stop loss and take profit, and the results counted honestly.",
      },
      {
        icon: "copier",
        title: "OG SIGNAL BOT",
        text: "Download it once and it copies every signal to your MT5 account. Start and stop it from Telegram.",
      },
      {
        icon: "bell",
        title: "Telegram alerts",
        text: "Signals, fills and closes straight to your phone with the Copy Trader B0T.",
      },
    ],
    note: "Trading is risky and you can lose money. Nothing here is financial advice.",
  },
  art: "signals",
  landing: "/welcome",
  home: "/signals",
  pages: [
    "/welcome",
    "/signals",
    "/signals/",
    // The live stream page (the Boss, 2026-12-09): public, for YouTube.
    "/live",
    "/results",
    "/copy",
    "/copier",
    "/admin/signals",
    "/store",
    "/buy-coins",
    "/buy-coins/",
    "/profile",
    "/settings",
    "/change-password",
    "/purchase-history",
    "/tg",
    "/tg-connect",
    "/app-return",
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
  features: { noNasheed: true, hubAccounts: true },
  revenuecat: { android: "", ios: "" },
};

/**
 * Di55 TRACKZ (the Boss, 2026-12-16: "Clone another version called music.ogbot.co.uk and it should match the
 * original from site including nasheeds"). OG B0T's music hub on its own address, exactly as on the main
 * site (Nasheed, the clean PG, 18+): only the header, tabs and start page are the sub app's. Website you
 * can install, and an Android app (the Boss, 2026-12-26: "make the ogbot music apk for google playstore").
 * The Android app wears the sub app's own header and tabs (hasMainShell, current.ts), never the main frame.
 */
export const OG_MUSIC: SubApp = {
  id: "og-music",
  name: "0G B0T - Di55 TRACKZ",
  shortName: "Di55 TRACKZ",
  host: "music.ogbot.co.uk",
  appId: "og.bot.music",
  iosBundleId: "uk.co.ogbot.music",
  accent: "#ef4444",
  tagline: "AI songs with real vocals, Nasheed to 18+",
  nativeShell: true,
  iosShell: false,
  manifest: "/manifests/og-music.webmanifest",
  tabs: ROAST_TRACKS.tabs,
  landingCopy: {
    title: "Make a song about anyone",
    line: "Type a name, pick a style, and OG B0T writes and sings the whole track.",
    points: [
      {
        icon: "mic",
        title: "Real vocals, full song",
        text: "Say who it's for and what it's about. OG B0T writes the lyrics and sings the whole track.",
      },
      {
        icon: "shield",
        title: "Nasheed, PG or 18+",
        text: "Every style from the music hub, Nasheed included, with clean PG or uncensored 18+.",
      },
      {
        icon: "share",
        title: "Cover art and a share link",
        text: "Every track gets its own artwork and a link to send to the group chat.",
      },
    ],
    guestCta: "Make a track free",
  },
  art: "music",
  landing: "/welcome",
  home: "/library",
  pages: ROAST_TRACKS.pages,
  features: { noNasheed: false, miniPlayer: true, mainShell: true },
  revenuecat: { android: "goog_KVgyGzIPGWxyuIklYPxiLcHijTR", ios: "" },
};

/**
 * The 0G F0RUM and Ask OG B0T (the Boss, 2026-12-28: "battle zone and personal section of my website extracted and
 * renamed to qna and forum but its the exact same swearing from the site ... just rename the headings it always
 * copies the site"). The site's own messenger page, so whatever changes there changes here.
 */
export const OG_FORUM: SubApp = {
  id: "og-forum",
  name: "Ask OG B0T",
  shortName: "Ask OG B0T",
  host: "forum.ogbot.co.uk",
  appId: "og.bot.forum",
  iosBundleId: "uk.co.ogbot.forum",
  accent: "#ef4444",
  tagline: "Your own daily assistant. Ask him anything",
  nativeShell: true,
  iosShell: false,
  manifest: "/manifests/og-forum.webmanifest",
  tabs: [
    { to: "/messenger", label: "ASK", icon: "forum" },
    { to: "/profile", label: "Account", icon: "account" },
  ],
  landingCopy: {
    title: "Ask OG B0T anything",
    line: "Your own daily assistant for questions, ideas, messages and plans. Fancy a cuss battle instead? That's what the 0G F0RUM is for.",
    points: [
      {
        icon: "mic",
        title: "0G F0RUM",
        text: "Everyone against OG B0T, live. Land a good one and win O.G CA$H.",
      },
      {
        icon: "shield",
        title: "Ask OG B0T",
        text: "Private, just you and him. Big or small, he helps with whatever you're doing today.",
      },
      {
        icon: "share",
        title: "One switch for the swearing",
        text: "Savage mode on and he swears at you. Off and the cheek stays clean. 18+ only.",
      },
    ],
  },
  art: "music",
  landing: "/welcome",
  home: "/messenger",
  pages: [
    "/welcome",
    "/messenger",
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
  features: { noNasheed: true, sitePersona: true },
  revenuecat: { android: "", ios: "" },
};

/**
 * Battle Zone (the Boss, 2026-12-29): you against OG B0T, clean, in its own room (battle-zone.server.ts), apart from the
 * 0G F0RUM. Built to Google Play's rules: adults only, rules agreed first, every line checked before it shows, OG B0T
 * the only target, nothing earned for an insult. He offers a diss track about the player, made in the music pages.
 */
export const BATTLE_ZONE: SubApp = {
  id: "battle-zone",
  name: "OG B0T Battle Zone",
  shortName: "Battle Zone",
  host: "battle.ogbot.co.uk",
  appId: "og.bot.battlezone",
  iosBundleId: "uk.co.ogbot.battlezone",
  manifest: "/manifests/battle-zone.webmanifest",
  accent: "#ef4444",
  tagline: "You against a robot with an answer for everything",
  nativeShell: true,
  iosShell: false,
  tabs: [
    { to: "/battle-zone", label: "Battle", icon: "forum" },
    { to: "/library", label: "My track", icon: "music" },
    { to: "/profile", label: "Account", icon: "account" },
  ],
  landingCopy: {
    title: "Out-talk the robot",
    line: "Throw your best comeback at OG B0T and see what comes back. Clean, quick and daft.",
    points: [
      {
        icon: "mic",
        title: "Comebacks, not abuse",
        text: "OG B0T is the only target. No swearing, and nothing about who anyone is.",
      },
      {
        icon: "shield",
        title: "Checked before it shows",
        text: "Every message is checked first. Report or block anything, right on the message.",
      },
      {
        icon: "share",
        title: "Your own diss track",
        text: "Tell him about yourself and he'll turn it into a song about you, if you ask him to.",
      },
    ],
    note: "For adults aged 18 and over. OG B0T is an AI.",
  },
  art: "music",
  landing: "/welcome",
  home: "/battle-zone",
  pages: [
    "/welcome",
    "/battle-zone",
    "/library",
    "/library/",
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
  features: {
    noNasheed: true,
    pgStyle: "insults",
    miniPlayer: true,
    adultsOnly: true,
    ownTracks: true,
  },
  revenuecat: { android: "", ios: "" },
};

/**
 * Whether music.ogbot.co.uk is connected (Lovable domain + Cloudflare record). Until then the main site
 * keeps its music hub and sends no one there; set true once https://music.ogbot.co.uk/welcome answers 200.
 */
export const MUSIC_APP_LIVE = true;

export const SUB_APPS: readonly SubApp[] = [
  ROAST_TRACKS,
  OG_SIGNALS,
  OG_MUSIC,
  OG_FORUM,
  BATTLE_ZONE,
];

export function subAppById(id: string | null | undefined): SubApp | null {
  return SUB_APPS.find((a) => a.id === id) ?? null;
}
