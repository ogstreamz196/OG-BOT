import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHost } from "@tanstack/react-start/server";
import { OG_MUSIC } from "@/sub-apps/registry";

/** The address this page was asked for, in the server's HTML and in the browser. */
const pageHost = createIsomorphicFn()
  .server(() => {
    try {
      return getRequestHost({ xForwardedHost: true });
    } catch {
      return "";
    }
  })
  .client(() => window.location.host);

/** Whether this is Di55 TRACKZ's own address, which has its own title, text and canonical. */
export function onMusicHost(): boolean {
  return pageHost().toLowerCase().split(":")[0] === OG_MUSIC.host;
}
