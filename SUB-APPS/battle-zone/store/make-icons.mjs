// Draws every Battle Zone icon from one drawing: OG B0T's TV head as a speech bubble. Run from the repo root after
// `npm i --no-save sharp`:  node SUB-APPS/battle-zone/store/make-icons.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const sharp = createRequire(process.env.SHARP_FROM ?? import.meta.url)("sharp");
const APP = "SUB-APPS/battle-zone";
const RES = `${APP}/android/app/src/main/res`;
const WEB = "public/icons/battle-zone";
mkdirSync(WEB, { recursive: true });

// 108 x 108, Android's adaptive icon grid. Everything stays inside the middle 66 circle.
const back = `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f43f3f"/><stop offset="1" stop-color="#8f1020"/></linearGradient></defs>
<rect width="108" height="108" fill="url(#b)"/>
<g fill="#ffffff" opacity="0.07">${Array.from({ length: 12 }, (_, i) => `<path d="M54 54 L${54 + 90 * Math.cos((i * Math.PI) / 6)} ${54 + 90 * Math.sin((i * Math.PI) / 6)} L${54 + 90 * Math.cos((i * Math.PI) / 6 + 0.26)} ${54 + 90 * Math.sin((i * Math.PI) / 6 + 0.26)}Z"/>`).join("")}</g>`;
const bubble = `M36 38 h36 a9 9 0 0 1 9 9 v18 a9 9 0 0 1 -9 9 h-19 l-11 9 v-9 h-6 a9 9 0 0 1 -9 -9 v-18 a9 9 0 0 1 9 -9 z`;
const aerials = (c) =>
  `<g stroke="${c}" stroke-width="3" stroke-linecap="round"><path d="M52 38 L44 28"/><path d="M56 38 L64 28"/></g><circle cx="43.5" cy="27" r="3.6" fill="${c}"/><circle cx="64.5" cy="27" r="3.6" fill="${c}"/>`;
const shades = `M33.5 47.5 h41 v3 c0 6 -3.5 9 -8.5 9 c-5 0 -8 -3 -8.7 -7.2 h-6.6 c-0.7 4.2 -3.7 7.2 -8.7 7.2 c-5 0 -8.5 -3 -8.5 -9 z`;
const grin = `M42 63.5 q12 7.5 25 -1.5`;
const face = `${aerials("#ffffff")}<path d="${bubble}" fill="#ffffff"/>
<path d="${shades}" fill="#141416"/><path d="M38.5 50.5 h4 l-3 5.5 q-1.8 -2 -1 -5.5z M62.5 50.5 h4 l-3 5.5 q-1.8 -2 -1 -5.5z" fill="#ffffff" opacity="0.85"/>
<path d="${grin}" fill="none" stroke="#141416" stroke-width="3.4" stroke-linecap="round"/>`;
// One colour, for Android's themed icons: the face is cut out, so it reads in any tint.
const mono = `<defs><mask id="m"><rect width="108" height="108" fill="#fff"/><path d="${shades}" fill="#000"/><path d="${grin}" fill="none" stroke="#000" stroke-width="3.4" stroke-linecap="round"/></mask></defs>
${aerials("#ffffff")}<path d="${bubble}" fill="#ffffff" mask="url(#m)"/>`;
const svg = (inner, box = "0 0 108 108", w = 108, h = 108) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}">${inner}</svg>`);
const draw = (inner, file, w, { box, h = w, flat } = {}) => {
  let s = sharp(svg(inner, box, w, h), { density: 72 }).resize(w, h);
  if (flat) s = s.flatten({ background: "#8f1020" });
  return s.png({ compressionLevel: 9 }).toFile(file);
};
const clip = (shape) => `<defs><clipPath id="c">${shape}</clipPath></defs><g clip-path="url(#c)">${back}${face}</g>`;
const MID = "15 15 78 78"; // what a launcher shows
const square = clip('<rect x="15" y="15" width="78" height="78" rx="17"/>');
const round = clip('<circle cx="54" cy="54" r="39"/>');

for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const at = `${RES}/mipmap-${d}`;
  await draw(back, `${at}/ic_launcher_background.png`, 108 * k, { flat: true });
  await draw(face, `${at}/ic_launcher_foreground.png`, 108 * k);
  await draw(mono, `${at}/ic_launcher_monochrome.png`, 108 * k);
  await draw(square, `${at}/ic_launcher.png`, 48 * k, { box: MID });
  await draw(round, `${at}/ic_launcher_round.png`, 48 * k, { box: MID });
}
// Google rounds the store icon itself: full square, no transparency.
await draw(back + face, `${APP}/store/icon-512.png`, 512, { box: MID, flat: true });
for (const [name, size, o] of [
  ["icon-512", 512, { box: MID }],
  ["icon-192", 192, { box: MID }],
  ["favicon", 64, { box: MID }],
])
  await draw(square, `${WEB}/${name}.png`, size, o);
await draw(back + face, `${WEB}/apple-touch-icon.png`, 180, { box: MID, flat: true });
for (const s of [192, 512]) await draw(back + face, `${WEB}/icon-maskable-${s}.png`, s, { box: "6 6 96 96", flat: true });

// Start-up pictures.
const splash = (w, h) => {
  const s = Math.min(w, h) * 0.42;
  return `<rect width="${w}" height="${h}" fill="#0a0c11"/><svg x="${(w - s) / 2}" y="${(h - s) / 2}" width="${s}" height="${s}" viewBox="${MID}">${square}</svg>`;
};
const SPLASH = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
for (const [d, [w, h]] of Object.entries(SPLASH)) {
  await draw(splash(w, h), `${RES}/drawable-port-${d}/splash.png`, w, { box: `0 0 ${w} ${h}`, h });
  await draw(splash(h, w), `${RES}/drawable-land-${d}/splash.png`, h, { box: `0 0 ${h} ${w}`, h: w });
}
await draw(splash(480, 320), `${RES}/drawable/splash.png`, 480, { box: "0 0 480 320", h: 320 });

// Google Play banner. Nothing important near the edges.
const F = 'font-family="Impact, Arial Black, sans-serif"';
await draw(
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a0a0d"/><stop offset="1" stop-color="#7f1020"/></linearGradient></defs>
<rect width="1024" height="500" fill="url(#g)"/>
<g fill="#ffffff" opacity="0.04"><path d="M0 500 L420 0 H560 L140 500Z M330 500 L750 0 H800 L380 500Z"/></g>
<svg x="70" y="72" width="356" height="356" viewBox="${MID}">${square}</svg>
<text x="478" y="222" ${F} font-size="104" fill="#ffffff">BATTLE ZONE</text>
<text x="480" y="290" ${F} font-size="44" fill="#fbbf24">Out-talk the robot</text>
<text x="480" y="344" font-family="Segoe UI, Arial, sans-serif" font-weight="600" font-size="27" fill="#f4f4f5">Quick, clean comebacks with OG B0T</text>`,
  `${APP}/store/feature-graphic-1024x500.png`,
  1024,
  { box: "0 0 1024 500", h: 500, flat: true },
);
console.log("done");
