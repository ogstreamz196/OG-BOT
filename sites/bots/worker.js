// Serves bots.ogstreamz.co.uk: one page and its profile pictures, nothing else.
import page from "./index.html";
import gaffer from "./img/og-b0t.webp";
import trade from "./img/trade.webp";
import copy from "./img/copy.webp";
import engine from "./img/engine.webp";
import codub from "./img/codub.webp";
import print from "./img/print.webp";
import crew from "./img/crew.webp";
import film from "./img/crew.mp4";
import gafferFilm from "./img/og-b0t.mp4";
import gafferStill from "./img/og-b0t-film.webp";
// Campaign art by Dot (shared pack 2026-12-24, OG-BOT PR #647), copied in unchanged.
import campaignHero from "./img/crew-campaign-hero.webp";
import campaignPortrait from "./img/crew-campaign-portrait.webp";

const IMAGES = { "og-b0t": gaffer, trade, copy, engine, codub, print, crew, "og-b0t-film": gafferStill, "crew-campaign-hero": campaignHero, "crew-campaign-portrait": campaignPortrait };
const FILMS = { crew: film, "og-b0t": gafferFilm };
const SAFE = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export default {
  fetch(req) {
    const { pathname } = new URL(req.url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Not allowed", { status: 405 });
    if (pathname === "/" || pathname === "/index.html")
      return new Response(page, { headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
    // The films (Meshy stills, animated with LTX). Phones and Safari ask for it in byte ranges.
    const f = pathname.match(/^\/img\/([a-z0-9-]+)\.mp4$/);
    if (f && FILMS[f[1]]) {
      const film = FILMS[f[1]], size = film.byteLength, r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
      const head = { ...SAFE, "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=86400" };
      if (!r) return new Response(film, { headers: { ...head, "content-length": String(size) } });
      let a = r[1] === "" ? size - Number(r[2]) : Number(r[1]), b = r[1] === "" || r[2] === "" ? size - 1 : Math.min(Number(r[2]), size - 1);
      if (!(a >= 0 && a <= b)) return new Response(null, { status: 416, headers: { ...head, "content-range": `bytes */${size}` } });
      return new Response(film.slice(a, b + 1), { status: 206, headers: { ...head, "content-range": `bytes ${a}-${b}/${size}`, "content-length": String(b - a + 1) } });
    }
    const m = pathname.match(/^\/img\/([a-z0-9-]+)\.webp$/);
    if (m && IMAGES[m[1]])
      return new Response(IMAGES[m[1]], { headers: { ...SAFE, "content-type": "image/webp", "cache-control": "public, max-age=86400" } });
    return Response.redirect(new URL("/", req.url).toString(), 302);
  },
};
