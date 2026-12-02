import type { CapacitorConfig } from "@capacitor/cli";

/**
 * OG B0T Roast Tracks: the phone apps (a SUB APP, see SUB-APPS/README.md).
 *
 * Like the OG B0T app, a thin native shell that loads the live site, so publishing the website
 * updates the app with no store review. The web view adds "OGSubApp/roast-tracks" to its user
 * agent, which switches the site into Roast Tracks mode (src/sub-apps): only the Music hub,
 * its own header and tabs, no Nasheed, and PG lyrics that still insult but never swear.
 * `webDir` is the offline page shown only when the phone can't reach the site.
 */
const config: CapacitorConfig = {
  appId: "og.bot.roasttracks",
  appName: "OG B0T Roast Tracks",
  webDir: "www",
  appendUserAgent: "OGSubApp/roast-tracks",
  server: {
    url: "https://ogbot.co.uk/library",
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: "always",
  },
};

export default config;
