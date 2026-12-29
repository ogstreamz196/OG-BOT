// The site on this computer against the PC's own private database, with one-click sign-in for the test accounts
// (accounts.mjs). Nothing here touches the live site. See README.md.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { DB_URL, SCHEMA, assertLocal, localKeys, sessionFor } from "./accounts.mjs";

assertLocal(DB_URL);
const keys = localKeys();
// Set before vite.config.ts is read, so these win over the .env files (which point at the live database).
Object.assign(process.env, {
  SUPABASE_URL: DB_URL,
  VITE_SUPABASE_URL: DB_URL,
  SUPABASE_PUBLISHABLE_KEY: keys.anon,
  VITE_SUPABASE_PUBLISHABLE_KEY: keys.anon,
  SUPABASE_SERVICE_ROLE_KEY: keys.service,
  SUPABASE_PROJECT_ID: "local",
  VITE_SUPABASE_PROJECT_ID: "local",
  DB_SCHEMA: SCHEMA,
  VITE_DB_SCHEMA: SCHEMA,
  VITE_STRIPE_PUBLISHABLE_KEY: "",
  VITE_PAYMENTS_CLIENT_TOKEN: "",
});
const base = (
  await import(/* @vite-ignore */ pathToFileURL(path.resolve(process.cwd(), "vite.config.ts")).href)
).default;

// The MCP plugin rejects Windows paths, and the site doesn't need it to run.
const strip = async (p) => {
  p = await p;
  if (Array.isArray(p)) return (await Promise.all(p.map(strip))).filter(Boolean);
  return p && /mcp/i.test(p.name ?? "") ? null : p;
};

/** /__as/new, /__as/member, /__as/pro, /__as/boss and /__as/guest: signs this address in (or out) and opens Home. */
const here = path.dirname(fileURLToPath(import.meta.url));
const signIn = {
  name: "test-accounts",
  configureServer(server) {
    server.middlewares.use("/__check.js", (_req, res) => {
      res.setHeader("Content-Type", "text/javascript");
      res.end(readFileSync(path.join(here, "page-check.js")));
    });
    server.middlewares.use("/__as/", async (req, res) => {
      const id = (req.url ?? "").replace(/^\/+/, "").split(/[/?]/)[0];
      const host = (req.headers.host ?? "").split(":")[0];
      const from = req.socket.remoteAddress ?? "";
      if (
        !/^(localhost|127\.0\.0\.1|[a-z]+\.localhost)$/.test(host) ||
        !/^(::1|(::ffff:)?127\.)/.test(from)
      ) {
        res.statusCode = 403;
        return res.end("This computer only.");
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      try {
        const session = id === "guest" ? null : await sessionFor(id, keys);
        const json = JSON.stringify(session).replaceAll("<", "\\u003c");
        res.end(
          `<!doctype html><script>localStorage.clear();const s=${json};if(s)localStorage.setItem("sb-127-auth-token",JSON.stringify(s));location.replace(s?"/":"/welcome")</script>`,
        );
      } catch (e) {
        res.statusCode = 500;
        res.end(`Couldn't sign in: ${String(e.message).replaceAll("<", "&lt;")}`);
      }
    });
  },
};

export default async (env) => {
  const c = await (typeof base === "function" ? base(env) : base);
  return {
    ...c,
    server: { ...c.server, host: "127.0.0.1", port: 5301, strictPort: true },
    plugins: [signIn, ...(await strip(c.plugins ?? []))],
  };
};
