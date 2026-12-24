// Serves bots.ogstreamz.co.uk: one page and its profile pictures, nothing else.
import page from "./index.html";
import gaffer from "./img/og-b0t.webp";
import trade from "./img/trade.webp";
import copy from "./img/copy.webp";
import engine from "./img/engine.webp";
import codub from "./img/codub.webp";
import print from "./img/print.webp";

const IMAGES = { "og-b0t": gaffer, trade, copy, engine, codub, print };
const SAFE = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export default {
  fetch(req) {
    const { pathname } = new URL(req.url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Not allowed", { status: 405 });
    if (pathname === "/" || pathname === "/index.html")
      return new Response(page, { headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
    const m = pathname.match(/^\/img\/([a-z0-9-]+)\.webp$/);
    if (m && IMAGES[m[1]])
      return new Response(IMAGES[m[1]], { headers: { ...SAFE, "content-type": "image/webp", "cache-control": "public, max-age=86400" } });
    return Response.redirect(new URL("/", req.url).toString(), 302);
  },
};
