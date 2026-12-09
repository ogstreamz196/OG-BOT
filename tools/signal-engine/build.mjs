// Builds the OG SIGNAL ENGINE (the signals scanner that runs on the Boss's PC) into one Node file.
// Used by vite.config.ts (served to the engine by /api/public/signal-engine, always the deployed code) and by
// `node tools/signal-engine/build.mjs out.mjs` for a local copy.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";

const require_ = createRequire(import.meta.url);

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");

/** Every table in the cloud database, from its generated types (for the PC's nightly copy of every table). */
export function cloudTables() {
  const fs = require_("node:fs");
  const lines = fs
    .readFileSync(path.join(root, "src/integrations/supabase/types.ts"), "utf8")
    .split("\n");
  const out = [];
  let inPublic = false;
  let inTables = false;
  for (const l of lines) {
    if (/^  public: \{$/.test(l)) inPublic = true;
    else if (inPublic && /^    Tables: \{$/.test(l)) inTables = true;
    else if (inTables && /^    Views: \{$/.test(l)) break;
    else if (inTables) {
      const m = /^      ([a-z0-9_]+): \{$/.exec(l);
      if (m) out.push(m[1]);
    }
  }
  return out;
}

export async function buildEngine() {
  const r = await build({
    define: { __OG_TABLES__: JSON.stringify(cloudTables()) },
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
