import type { CapacitorConfig } from "@capacitor/cli";

/**
 * OG B0T Battle Zone: the Android app (a SUB APP, see SUB-APPS/README.md).
 *
 * A thin native shell that loads the live site. "OGSubApp/battle-zone" in its user agent switches the site into Battle
 * Zone: its own room, music about the player only, and account pages. Nothing leads out to the rest of OG B0T.
 * `webDir` is the offline page shown only when the phone can't reach the site.
 */
const config: CapacitorConfig = {
  appId: "og.bot.battlezone",
  appName: "Battle Zone",
  webDir: "www",
  appendUserAgent: "OGSubApp/battle-zone",
  server: {
    url: "https://ogbot.co.uk/battle-zone",
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
