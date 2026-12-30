import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectSubApp, subAppAllows, subAppStyles } from "./detect";
import { OG_SIGNALS, ROAST_TRACKS, SUB_APPS } from "./registry";
import { shouldMoveToHub } from "./hub-move";
import { buildTrackPlan } from "@/lib/track-plan";

describe("which sub app a page is running as", () => {
  it("its own address, the phone app's tag, or the preview switch; never OG B0T's own site", () => {
    expect(detectSubApp({ hostname: "roasttracks.ogbot.co.uk" })).toBe(ROAST_TRACKS);
    expect(
      detectSubApp({
        hostname: "ogbot.co.uk",
        userAgent: "Mozilla/5.0 (Linux) OGSubApp/roast-tracks",
      }),
    ).toBe(ROAST_TRACKS);
    expect(detectSubApp({ hostname: "ogbot.co.uk", search: "?subapp=roast-tracks" })).toBe(
      ROAST_TRACKS,
    );
    expect(detectSubApp({ hostname: "ogbot.co.uk", cookie: "a=1; og_subapp=roast-tracks" })).toBe(
      ROAST_TRACKS,
    );
    expect(
      detectSubApp({
        hostname: "ogbot.co.uk",
        cookie: "og_subapp=roast-tracks",
        search: "?subapp=off",
      }),
    ).toBeNull();
    expect(detectSubApp({ hostname: "ogbot.co.uk", userAgent: "Mozilla/5.0" })).toBeNull();
    expect(detectSubApp({ hostname: "ogbot.co.uk", search: "?subapp=nope" })).toBeNull();
  });

  it("Roast Tracks opens the Music hub and account pages, nothing else", () => {
    for (const p of [
      "/welcome",
      "/library",
      "/library/abc",
      "/track/xyz",
      "/store",
      "/profile",
      "/terms",
    ])
      expect(subAppAllows(ROAST_TRACKS, p)).toBe(true);
    for (const p of ["/", "/messenger", "/community", "/signals", "/sports", "/admin", "/copier"])
      expect(subAppAllows(ROAST_TRACKS, p)).toBe(false);
  });

  it("Roast Tracks never offers Nasheed; OG B0T still does", () => {
    const styles = ["Hip Hop", "Nasheed", "Drill"];
    expect(subAppStyles(ROAST_TRACKS, styles)).toEqual(["Hip Hop", "Drill"]);
    expect(subAppStyles(null, styles)).toEqual(styles);
  });

  it("the PG insult style reaches the lyrics writer, only for a PG track", () => {
    const base = {
      title: "T",
      subjectName: "Dave",
      description: "",
      style: "Drill",
      language: "English",
      vocal: "Mix voice",
      vocalsOnly: false,
      beatPath: "",
      targetMinutes: 3,
      isPublic: true,
      isNasheed: false,
      foulMouth: false,
      foulIntensity: 0,
    };
    expect(buildTrackPlan({ ...base, pgStyle: "insults" }).plan.lyrics.pgStyle).toBe("insults");
    expect(buildTrackPlan(base).plan.lyrics.pgStyle).toBeUndefined();
    expect(
      buildTrackPlan({ ...base, foulMouth: true, foulIntensity: 3, pgStyle: "insults" }).plan.lyrics
        .pgStyle,
    ).toBeUndefined();
  });
});

describe("OG Signals (the Boss, 2026-12-04)", () => {
  it("runs on its own address and opens the signals pages only", () => {
    expect(detectSubApp({ hostname: "signals.ogbot.co.uk" })).toBe(OG_SIGNALS);
    expect(detectSubApp({ hostname: "ogbot.co.uk", search: "?subapp=og-signals" })).toBe(
      OG_SIGNALS,
    );
    for (const p of [
      "/welcome",
      "/signals",
      "/copy",
      "/copier",
      "/store",
      "/profile",
      "/admin/signals",
      "/live",
    ])
      expect(subAppAllows(OG_SIGNALS, p)).toBe(true);
    for (const p of [
      "/",
      "/library",
      "/messenger",
      "/community",
      "/sports",
      "/admin",
      "/admin/users",
    ])
      expect(subAppAllows(OG_SIGNALS, p)).toBe(false);
  });

  it("copies logins to the hub only in OG Signals, and only real ones", () => {
    expect(shouldMoveToHub(OG_SIGNALS, "dave", "secret1")).toBe(true);
    expect(shouldMoveToHub(OG_SIGNALS, "dave", "123")).toBe(false);
    expect(shouldMoveToHub(ROAST_TRACKS, "dave", "secret1")).toBe(false);
    expect(shouldMoveToHub(null, "dave", "secret1")).toBe(false);
  });

  it("never shows the word VIP or a model name to members", () => {
    const words = JSON.stringify(OG_SIGNALS.landingCopy) + OG_SIGNALS.name + OG_SIGNALS.tagline;
    expect(words).not.toMatch(/\bVIP\b|roast|supabase/i);
  });
});

describe("each sub app's folder in SUB-APPS matches the web side", () => {
  for (const app of SUB_APPS) {
    it(app.id, () => {
      const dir = `${process.cwd()}/SUB-APPS/${app.id}`;
      const json = JSON.parse(readFileSync(`${dir}/app.json`, "utf8"));
      expect(json).toMatchObject({
        id: app.id,
        name: app.name,
        shortName: app.shortName,
        appId: app.appId,
        iosBundleId: app.iosBundleId,
        host: app.host,
        userAgentTag: `OGSubApp/${app.id}`,
        accent: app.accent,
      });
      for (const p of [app.landing, app.home, ...app.tabs.map((t) => t.to)])
        expect(subAppAllows(app, p)).toBe(true);
      if (app.manifest) {
        const m = JSON.parse(readFileSync(`${process.cwd()}/public${app.manifest}`, "utf8"));
        expect(m).toMatchObject({ short_name: app.shortName, start_url: app.home });
      }
      // Web-only apps (OG Signals) have no phone projects.
      if (!app.nativeShell) return;
      const cap = readFileSync(`${dir}/capacitor.config.ts`, "utf8");
      expect(cap).toContain(`appId: "${app.appId}"`);
      expect(cap).toContain(`appendUserAgent: "OGSubApp/${app.id}"`);
      const gradle = readFileSync(`${dir}/android/app/build.gradle`, "utf8");
      expect(gradle).toContain(`applicationId "${app.appId}"`);
      if (app.iosShell === false) return;
      const ios = readFileSync(`${dir}/ios/App/App.xcodeproj/project.pbxproj`, "utf8");
      expect(ios).toContain(`PRODUCT_BUNDLE_IDENTIFIER = ${app.iosBundleId};`);
    });
  }
});

describe("Di55 TRACKZ (music.ogbot.co.uk)", () => {
  it("is the main site's music hub: Nasheed and the clean PG stay", async () => {
    const { OG_MUSIC } = await import("./registry");
    const { subAppStyles, musicAppRedirect } = await import("./detect");
    expect(detectSubApp({ hostname: "music.ogbot.co.uk" })?.id).toBe("og-music");
    expect(OG_MUSIC.features.noNasheed).toBe(false);
    expect(OG_MUSIC.features.pgStyle).toBeUndefined();
    expect(subAppStyles(OG_MUSIC, ["Nasheed", "Rap"])).toContain("Nasheed");
    // ogbot.co.uk/library goes there on the website, once live; never in the phone app or elsewhere.
    const web = {
      hostname: "ogbot.co.uk",
      pathname: "/library/abc",
      search: "?x=1",
      native: false,
    };
    expect(musicAppRedirect(web, true)).toBe("https://music.ogbot.co.uk/library/abc?x=1");
    expect(musicAppRedirect(web, false)).toBeNull();
    expect(musicAppRedirect({ ...web, native: true }, true)).toBeNull();
    expect(musicAppRedirect({ ...web, pathname: "/signals" }, true)).toBeNull();
    expect(musicAppRedirect({ ...web, hostname: "music.ogbot.co.uk" }, true)).toBeNull();
  });
});

describe("Di55 TRACKZ looks exactly like the main site", () => {
  it("uses the main frame, and the rest of OG B0T opens on ogbot.co.uk", async () => {
    const { OG_MUSIC } = await import("./registry");
    const { mainSiteRedirect } = await import("./detect");
    expect(OG_MUSIC.features.mainShell).toBe(true);
    expect(ROAST_TRACKS.features.mainShell).toBeFalsy();
    const on = { hostname: "music.ogbot.co.uk", search: "" };
    expect(mainSiteRedirect(OG_MUSIC, { ...on, pathname: "/messenger" })).toBe(
      "https://ogbot.co.uk/messenger",
    );
    // Never out of the phone app: the rest of OG B0T isn't in it.
    expect(mainSiteRedirect(OG_MUSIC, { ...on, pathname: "/messenger", native: true })).toBeNull();
    expect(mainSiteRedirect(OG_MUSIC, { ...on, pathname: "/" })).toBeNull();
    expect(
      mainSiteRedirect(OG_MUSIC, { hostname: "ogbot.co.uk", pathname: "/messenger" }),
    ).toBeNull();
    expect(
      mainSiteRedirect(ROAST_TRACKS, { hostname: ROAST_TRACKS.host, pathname: "/messenger" }),
    ).toBeNull();
  });
});

describe("0G F0RUM and Ask OG B0T (the Boss, 2026-12-28)", () => {
  it("is the site's own chat, with the site's swearing rules, and nothing else", async () => {
    const { OG_FORUM, OG_MUSIC } = await import("./registry");
    expect(detectSubApp({ hostname: "ogbot.co.uk", userAgent: "x OGSubApp/og-forum" })).toBe(
      OG_FORUM,
    );
    expect(subAppAllows(OG_FORUM, "/messenger")).toBe(true);
    for (const p of ["/", "/library", "/signals", "/admin", "/store", "/buy-coins"])
      expect(subAppAllows(OG_FORUM, p)).toBe(false);
    // Only this phone app talks like the site; 18+ is still checked on the account (age-mode.ts).
    expect(SUB_APPS.filter((a) => a.features.sitePersona)).toEqual([OG_FORUM]);
    expect(OG_MUSIC.name).toBe("0G B0T - Di55 TRACKZ");
    for (const a of SUB_APPS) expect(a.name.length).toBeLessThanOrEqual(30);
  });
});

describe("Battle Zone (Google Play, 2026-12-30)", () => {
  it("is adults only, clean, about the player only, with nothing leading to the rest of OG B0T", async () => {
    const { BATTLE_ZONE } = await import("./registry");
    expect(detectSubApp({ hostname: "ogbot.co.uk", userAgent: "x OGSubApp/battle-zone" })).toBe(
      BATTLE_ZONE,
    );
    expect(BATTLE_ZONE.features).toMatchObject({
      adultsOnly: true,
      ownTracks: true,
      pgStyle: "insults",
    });
    expect(BATTLE_ZONE.features.sitePersona).toBeFalsy();
    for (const p of [
      "/battle-zone",
      "/library",
      "/library/abc",
      "/terms",
      "/policy",
      "/delete-account",
    ])
      expect(subAppAllows(BATTLE_ZONE, p)).toBe(true);
    for (const p of ["/", "/messenger", "/community", "/buy-coins", "/store", "/signals", "/admin"])
      expect(subAppAllows(BATTLE_ZONE, p)).toBe(false);
  });

  it("sells nothing inside the app and asks for the internet only", () => {
    const dir = `${process.cwd()}/SUB-APPS/battle-zone`;
    const read = (f: string) => readFileSync(`${dir}/${f}`, "utf8");
    expect(read("package.json")).not.toContain("purchases");
    expect(
      read("android/app/src/main/AndroidManifest.xml").match(/<uses-permission/g),
    ).toHaveLength(1);
    expect(read("android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml")).toContain(
      "<monochrome",
    );
  });
});
