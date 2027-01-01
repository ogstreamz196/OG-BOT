// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import { loadEnv } from "vite";
import path from "node:path";
import { VitePWA } from "vite-plugin-pwa";
import { legacyCssPlugin } from "./vite-legacy-css";
import { pwaOnce } from "./vite-pwa-once";

const serverEnv = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
Object.assign(process.env, serverEnv);

// The zips are made before the build starts, into public/sub-apps/ (git-ignored), so Vite copies them with the
// site's other public files whatever the hosting target (2026-12-02: written into .output/public after the
// build, they never reached the hosted site and the links were 404 live). Once per build.
let subAppsPacked = false;
function subAppPackages() {
  return {
    name: "sub-app-packages",
    apply: "build" as const,
    async buildStart() {
      if (subAppsPacked) return;
      subAppsPacked = true;
      try {
        const { packAll } = await import("./scripts/sub-apps/pack.mjs");
        for (const w of packAll(path.resolve(process.cwd(), "public/sub-apps")))
          console.log(`[sub-apps] public/sub-apps/${w}`);
      } catch (e) {
        console.warn(`[sub-apps] packages skipped: ${(e as Error).message}`);
      }
    },
  };
}

// OG SIGNAL ENGINE (tools/signal-engine): the signals scanner the Boss's PC runs, built from this same code on
// every build so the PC always gets what's deployed (served by /api/public/signal-engine). Never fails the build:
// on any error the engine module is empty and the PC keeps running its current version.
let engineCode: Promise<string> | null = null;
// Why the last build failed, served (with the version) at ?file=engine-status so a stuck PC can be explained
// (2026-12-20: the PC sat on one version for a week and nothing said why).
let engineError = "";
function signalEngine() {
  const id = "\0virtual:signal-engine";
  return {
    name: "signal-engine",
    resolveId: (s: string) => (s === "virtual:signal-engine" ? id : null),
    async load(s: string) {
      if (s !== id) return null;
      engineCode ??= import("./tools/signal-engine/build.mjs")
        .then((m) => m.buildEngine())
        .catch((e: Error & { errors?: { text?: string; location?: { file?: string; line?: number } }[] }) => {
          const first = e.errors?.[0];
          engineError = (
            first ? `${first.text ?? ""} (${first.location?.file ?? "?"}:${first.location?.line ?? "?"})` : e.message
          ).slice(0, 400);
          console.warn(`[signal-engine] not built: ${engineError}`);
          return "";
        });
      const code = await engineCode;
      return `export default ${JSON.stringify(code)};\nexport const buildError = ${JSON.stringify(engineError)};`;
    },
  };
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // Hide internal logic in shipped bundles so the foul-mouth lexicon, persona
    // prompts, and other server-side strings cannot be traced back to source.
    build: {
      sourcemap: false,
      minify: "esbuild",
      // The Intel PC build (NITRO_PRESET=node-server, tools/site-server): a Lovable package tries
      // `cloudflare:workers` inside a try/catch, which only exists on Cloudflare, so it's left out there.
      ...(process.env.NITRO_PRESET?.startsWith("node") ? { rollupOptions: { external: ["cloudflare:workers"] } } : {}),
    },
    css: { devSourcemap: false },
    resolve: {
      alias: [
        {
          find: /^entities\/lib\/decode\.js$/,
          replacement: path.resolve(process.cwd(), "node_modules/entities/lib/decode.js"),
        },
        {
          find: /^entities\/lib\/encode\.js$/,
          replacement: path.resolve(process.cwd(), "node_modules/entities/lib/encode.js"),
        },
      ],
    },
    plugins: [
      // SUB APPS (SUB-APPS/<id>): the ready-to-build Android and iOS zips, made fresh on every build so OG VAULT's
      // download links (/sub-apps/<id>/repos/) always match the code. Never fails the site build.
      subAppPackages(),
      signalEngine(),
      mcpPlugin(),
      legacyCssPlugin(),
      pwaOnce(VitePWA({
        strategies: "generateSW",
        registerType: "autoUpdate",
        injectRegister: null,
        manifest: false,
        filename: "sw.js",
        // The published site is .output/public (nitro). Writing the worker to
        // Vite's default dist/ meant /sw.js was never deployed.
        outDir: ".output/public",
        devOptions: { enabled: false },
        workbox: {
          // Nothing is downloaded up front: the build has ~500 files (~20MB,
          // mostly code-highlighting languages that load on demand). Built
          // assets are cached as they're used (og-assets below) instead.
          globPatterns: ["favicon.png"],
          navigateFallback: null,
          // Opens the track page when a "track ready" notification is tapped.
          // v=2 (2027-01-01) gives /sw.js a new ETag: Cloudflare kept a cut-short copy saved under the old one.
          importScripts: ["/sw-notify.js?v=2"],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === "navigate" &&
                !url.pathname.startsWith("/~oauth") &&
                !url.pathname.startsWith("/auth") &&
                !url.pathname.startsWith("/api/") &&
                // Shared tracks carry a short-lived audio link: always load them fresh.
                !url.pathname.startsWith("/track/"),
              handler: "NetworkFirst",
              options: {
                cacheName: "og-pages",
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 20, maxAgeSeconds: 7 * 24 * 3600 },
              },
            },
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && url.pathname.startsWith("/assets/"),
              handler: "CacheFirst",
              options: {
                cacheName: "og-assets",
                expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 3600 },
              },
            },
            {
              urlPattern: ({ url }) =>
                url.origin === "https://fonts.googleapis.com" ||
                url.origin === "https://fonts.gstatic.com",
              handler: "StaleWhileRevalidate",
              options: {
                cacheName: "og-fonts",
                expiration: { maxEntries: 40, maxAgeSeconds: 365 * 24 * 3600 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ url, request }) =>
                request.destination === "image" &&
                url.pathname.includes("/storage/v1/object/public/"),
              handler: "CacheFirst",
              options: {
                cacheName: "og-images",
                expiration: { maxEntries: 150, maxAgeSeconds: 14 * 24 * 3600 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      })),
    ],
  },
});
