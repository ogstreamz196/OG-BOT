import type { CapacitorConfig } from "@capacitor/cli";

/**
 * 0G B0T - Di55 TRACKZ: the Android app (a SUB APP, see SUB-APPS/README.md).
 *
 * A thin native shell that loads the live site, so publishing the website updates the app with no store
 * review. "OGSubApp/og-music" in its user agent switches the site into Di55 TRACKZ, and in the phone app
 * (never on the website) it gets its own header and tabs, with nothing leading out to the rest of OG B0T.
 * `webDir` is the offline page shown only when the phone can't reach the site.
 */
const config: CapacitorConfig = {
  appId: "og.bot.music",
  appName: "0G B0T - Di55 TRACKZ",
  webDir: "www",
  appendUserAgent: "OGSubApp/og-music",
  server: {
    url: "https://music.ogbot.co.uk/library",
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
