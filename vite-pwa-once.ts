import type { Plugin } from "vite";

/**
 * vite-plugin-pwa writes /sw.js once for every part of the build (browser, then server). The server notes each public
 * file's size before the last write, so visitors got a service worker cut short that asked for a file the server didn't
 * know: no notifications and no offline cache (2026-12-31, on the Intel). Now only the browser build writes it.
 */
export function pwaOnce(plugins: Plugin[]): Plugin[] {
  return plugins.map((p) =>
    p.name === "vite-plugin-pwa:build"
      ? { ...p, applyToEnvironment: (env) => env.name === "client" }
      : p,
  );
}
