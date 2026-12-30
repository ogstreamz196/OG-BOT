/** Every Di55 TRACKZ icon and its Google Play banner, drawn from OG BOT's artwork, so they always match: OG BOT on a record.
 * Needs the `sharp` package, which this repo doesn't install: SHARP=<folder of a project that has it> node scripts/sub-apps/music-icons.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const sharp = createRequire(join(resolve(process.env.SHARP ?? root), "package.json"))("sharp");
const app = join(root, "SUB-APPS/og-music");
const res = join(app, "android/app/src/main/res");
const web = join(root, "public/icons/music");
const master = join(root, "src/assets/og-bot-master-logo.webp");

const uri = (buffer) => `data:image/png;base64,${buffer.toString("base64")}`;
const face = uri(
  await sharp(master).extract({ left: 407, top: 175, width: 700, height: 700 }).png().toBuffer(),
);
const DEFS = `<defs>
<radialGradient id="bg" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#7A1218"/><stop offset="1" stop-color="#16060A"/></radialGradient>
<linearGradient id="red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF6B5E"/><stop offset="1" stop-color="#D4202A"/></linearGradient>
<linearGradient id="shine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".26"/></linearGradient>
<clipPath id="label"><circle cx="256" cy="256" r="160"/></clipPath></defs>`;
const grooves = [226, 215, 204, 193]
  .map(
    (r) => `<circle cx="256" cy="256" r="${r}" fill="none" stroke="#3A3D46" stroke-width="2.5"/>`,
  )
  .join("");
// A pair of quavers, lower right.
const NOTE = "M-30 34 V-44 L46 -60 V18 A22 17 0 1 1 30 3 V-28 L-14 -19 V50 A22 17 0 1 1 -30 34 Z";
// `n` is the middle of the note: further in where a phone cuts the icon round.
const record = (
  n,
) => `<circle cx="256" cy="256" r="236" fill="#08090D"/>${grooves}<circle cx="256" cy="256" r="236" fill="url(#shine)"/>
<circle cx="256" cy="256" r="178" fill="url(#red)"/><image clip-path="url(#label)" x="90" y="90" width="332" height="332" href="${face}"/>
<circle cx="${n}" cy="${n}" r="76" fill="url(#red)" stroke="#08090D" stroke-width="10"/><path transform="translate(${n - 4} ${n + 2}) scale(.9)" fill="#fff" d="${NOTE}"/>`;
const svg = (body, w = 512, h = 512) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${DEFS}${body}</svg>`,
  );
const at = (scale, note = 403) =>
  `<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${record(note)}</g>`;
const back = (rx = 0) => `<rect width="512" height="512" rx="${rx}" fill="url(#bg)"/>`;
const any = svg(back(112) + at(0.98));
const full = svg(back() + at(0.96));
const maskable = svg(back() + at(0.8, 366));
const round = svg(`<circle cx="256" cy="256" r="256" fill="url(#bg)"/>${at(0.96, 366)}`);
const foreground = svg(at(0.64, 366)); // Android promises only the middle 66 of 108

async function png(source, size, file, smaller = true) {
  mkdirSync(dirname(file), { recursive: true });
  await sharp(source, { density: 144 })
    .resize(size, size)
    .png(smaller ? { palette: true, quality: 92, effort: 10 } : { compressionLevel: 9 })
    .toFile(file);
}
const sizes = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
await Promise.all([
  png(any, 192, join(web, "icon-192.png")),
  png(any, 512, join(web, "icon-512.png")),
  png(maskable, 192, join(web, "icon-maskable-192.png")),
  png(maskable, 512, join(web, "icon-maskable-512.png")),
  png(full, 180, join(web, "apple-touch-icon.png")),
  png(any, 64, join(web, "favicon.png")),
  png(full, 512, join(app, "store/icon-512.png"), false),
  ...Object.entries(sizes).flatMap(([d, n]) => [
    png(any, 48 * n, join(res, `mipmap-${d}/ic_launcher.png`)),
    png(round, 48 * n, join(res, `mipmap-${d}/ic_launcher_round.png`)),
    png(foreground, 108 * n, join(res, `mipmap-${d}/ic_launcher_foreground.png`)),
  ]),
]);

// One colour, for phones set to themed icons: the record's edge, and OG BOT's TV with shades and a grin cut out of it.
const MARK =
  `M20 256 A236 236 0 1 1 492 256 A236 236 0 1 1 20 256 Z M62 256 A194 194 0 1 0 450 256 A194 194 0 1 0 62 256 Z
M170 196 H342 A34 34 0 0 1 376 230 V332 A34 34 0 0 1 342 366 H170 A34 34 0 0 1 136 332 V230 A34 34 0 0 1 170 196 Z
M160 230 V244 Q160 286 200 286 Q236 286 244 252 H268 Q276 286 312 286 Q352 286 352 244 V230 Z M190 312 Q206 346 256 346 Q306 346 322 312 Z
M241 196 L223 196 L188.5 140.8 A15 15 0 1 1 198.6 134.2 Z M289 196 L271 196 L313.4 134.2 A15 15 0 1 1 323.5 140.8 Z`.replace(
    /\n/g,
    " ",
  );
const made = `<?xml version="1.0" encoding="utf-8"?>\n<!-- Made by scripts/sub-apps/music-icons.mjs -->\n`;
writeFileSync(
  join(res, "drawable/ic_launcher_monochrome.xml"),
  `${made}<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="512" android:viewportHeight="512"><group android:pivotX="256" android:pivotY="256" android:scaleX="0.6" android:scaleY="0.6"><path android:fillColor="#FFFFFFFF" android:fillType="evenOdd" android:pathData="${MARK}"/></group></vector>\n`,
);
writeFileSync(
  join(res, "drawable/ic_launcher_background.xml"),
  `${made}<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><gradient android:type="radial" android:centerX="0.5" android:centerY="0.45" android:gradientRadius="65%p" android:startColor="#7A1218" android:endColor="#16060A" /></shape>\n`,
);
for (const name of ["ic_launcher", "ic_launcher_round"])
  writeFileSync(
    join(res, `mipmap-anydpi-v26/${name}.xml`),
    `${made}<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@drawable/ic_launcher_monochrome"/>
</adaptive-icon>\n`,
  );

const banner = `<rect width="1024" height="500" fill="url(#bg)"/><g transform="translate(560 34) scale(.844)">${record(403)}</g>
<g font-family="Arial Black, Arial" font-weight="900" fill="#fff"><text x="56" y="150" font-size="44" fill="#FF6B5E">0G B0T</text><text x="52" y="250" font-size="104">Di55</text><text x="52" y="340" font-size="86" textLength="470" lengthAdjust="spacingAndGlyphs">TRACKZ</text></g>
<text x="56" y="402" font-family="Arial" font-size="32" fill="#F1D9DA">Diss tracks with real vocals.</text>`;
await sharp(svg(banner, 1024, 500))
  .flatten({ background: "#16060A" })
  .png({ compressionLevel: 9 })
  .toFile(join(app, "store/feature-graphic-1024x500.png"));
