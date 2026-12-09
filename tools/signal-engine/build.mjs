// Builds the OG SIGNAL ENGINE (the signals scanner that runs on the Boss's PC) into one Node file.
// Used by vite.config.ts (served to the engine by /api/public/signal-engine, always the deployed code) and by
// `node tools/signal-engine/build.mjs out.mjs` for a local copy.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");

export async function buildEngine() {
  const r = await build({
    entryPoints: [path.join(here, "engine.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    minify: true,
    write: false,
    legalComments: "none",
    logLevel: "silent",
    alias: {
      "@": path.join(root, "src"),
      "@tanstack/react-router": path.join(here, "shims/react-router.ts"),
      "@tanstack/react-start/server": path.join(here, "shims/react-start.ts"),
      "@tanstack/react-start": path.join(here, "shims/react-start.ts"),
    },
    // Node's own modules; everything else (the database client, Stripe) goes inside.
    banner: {
      js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
    },
  });
  return r.outputFiles[0].text;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const fs = await import("node:fs");
  const out = process.argv[2] ?? "og-signal-engine.mjs";
  fs.writeFileSync(out, await buildEngine());
  console.log("wrote", out);
}
