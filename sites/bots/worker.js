// Serves bots.ogstreamz.co.uk (also botz.ogstreamz.co.uk, bots.ogbot.co.uk, botz.ogbot.co.uk).
// The page and the profile pictures are packed into the script; films and their stills live in the R2 bucket
// `ogstreamz-bots` (binding MEDIA: films/<id>.mp4, img/<name>.webp), so the script stays small.
import page from "./index.html";
import gaffer from "./img/og-b0t.webp";
import trade from "./img/trade.webp";
import copy from "./img/copy.webp";
import engine from "./img/engine.webp";
import codub from "./img/codub.webp";
import print from "./img/print.webp";
import crew from "./img/crew.webp";
// Campaign art by Dot (shared pack 2026-12-24, OG-BOT PR #647), copied in unchanged.
import campaignHero from "./img/crew-campaign-hero.webp";
import campaignPortrait from "./img/crew-campaign-portrait.webp";

const IMAGES = { "og-b0t": gaffer, trade, copy, engine, codub, print, crew, "crew-campaign-hero": campaignHero, "crew-campaign-portrait": campaignPortrait };
const SAFE = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

/** One file from R2, in byte ranges when asked (phones and Safari need that for video). */
async function fromBucket(env, key, type, req) {
  const range = req.headers.get("range");
  const obj = await env.MEDIA.get(key, range ? { range: req.headers } : {});
  if (!obj) return null;
  const head = { ...SAFE, "content-type": type, "accept-ranges": "bytes", "cache-control": "public, max-age=86400", etag: obj.httpEtag };
  if (range && obj.range) {
    const start = obj.range.offset ?? (obj.range.suffix !== undefined ? obj.size - obj.range.suffix : 0);
    const len = obj.range.length ?? (obj.range.suffix ?? obj.size - start);
    return new Response(obj.body, { status: 206, headers: { ...head, "content-range": `bytes ${start}-${start + len - 1}/${obj.size}`, "content-length": String(len) } });
  }
  return new Response(obj.body, { headers: { ...head, "content-length": String(obj.size) } });
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Not allowed", { status: 405 });
    if (pathname === "/" || pathname === "/index.html")
      return new Response(page, { headers: { ...SAFE, "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
    let m = pathname.match(/^\/img\/([a-z0-9-]+)\.webp$/);
    if (m && IMAGES[m[1]])
      return new Response(IMAGES[m[1]], { headers: { ...SAFE, "content-type": "image/webp", "cache-control": "public, max-age=86400" } });
    try {
      if (m) { const r = await fromBucket(env, `img/${m[1]}.webp`, "image/webp", req); if (r) return r; }
      m = pathname.match(/^\/img\/([a-z0-9-]+)\.mp4$/);
      if (m) { const r = await fromBucket(env, `films/${m[1]}.mp4`, "video/mp4", req); if (r) return r; }
    } catch (e) {
      console.error("[bots] media", String(e).slice(0, 120));
    }
    if (pathname.startsWith("/img/")) return new Response("Not found", { status: 404, headers: SAFE });
    return Response.redirect(new URL("/", req.url).toString(), 302);
  },
};
