// Sub app packages (the Boss, 2026-12-02: "add GitHub clone inside Roast Tracks > App repos > webapp, iOS and
// Android … wire this up properly, it's very important because it's what I will download later to make the
// APK and IPA files").
//
// For each sub app in SUB-APPS/<id>, two zips that build on their own: unzip, open, build.
//   <id>-android.zip  android/ + the Capacitor libraries it needs (node_modules, Android parts only)
//   <id>-ios.zip      ios/ + the Capacitor libraries it needs (node_modules, iOS parts only)
// The projects normally use the repo's own node_modules three folders up; in the zip the libraries sit
// beside the project, so those paths are rewritten. Built into the site on every publish (vite.config.ts,
// sub-app-packages plugin) at /sub-apps/<id>/repos/, so OG VAULT's download links always match the code.
// Never throws from the site build: a failure only skips the zips.
//
//   node scripts/sub-apps/pack.mjs [outDir]     (default: dist-sub-apps/)
import { deflateRawSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const SKIP_DIRS = new Set(["build", ".gradle", ".idea", ".cxx", "DerivedData", "Pods", "xcuserdata", ".build", ".swiftpm"]);
const SKIP_FILES = new Set(["local.properties", ".DS_Store"]);

// --- a small zip writer (deflate, CRC-32), so the site build needs no extra package ---
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** files: [{ name, data: Buffer, mode? }] -> zip Buffer. */
export function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const DOS_TIME = 0; // 00:00:00
  const DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 2; // 2 Dec 2026, so builds are byte-identical
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const crc = crc32(f.data);
    const packed = deflateRawSync(f.data, { level: 9 });
    const store = packed.length >= f.data.length;
    const body = store ? f.data : packed;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(store ? 0 : 8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE((3 << 8) | 20, 4); // made by Unix, so file modes (gradlew) survive
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(store ? 0 : 8, 10);
    cen.writeUInt16LE(DOS_TIME, 12);
    cen.writeUInt16LE(DOS_DATE, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(f.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(((f.mode ?? 0o100644) << 16) >>> 0, 38);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += 30 + name.length + body.length;
  }
  const cenSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

/** Every file under dir (skipping build output), as paths relative to base. */
function walk(dir, base, skipNamed = new Set()) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || skipNamed.has(e.name) || e.name === "node_modules") continue;
      out.push(...walk(p, base, skipNamed));
    } else if (e.isFile() && !SKIP_FILES.has(e.name)) {
      out.push(relative(base, p).split(sep).join("/"));
    }
  }
  return out;
}

const PLATFORM = {
  android: { project: "android", native: "@capacitor/android", other: "ios" },
  ios: { project: "ios", native: "@capacitor/ios", other: "android" },
};

/** The zips for one sub app, one per phone project it has: { "<id>-android.zip": Buffer, "<id>-ios.zip": Buffer }. */
export function packSubApp(id) {
  const app = join(ROOT, "SUB-APPS", id);
  const pkg = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
  const deps = Object.keys(pkg.dependencies ?? {});
  const out = {};
  for (const [platform, cfg] of Object.entries(PLATFORM)) {
    if (!existsSync(join(app, cfg.project))) continue; // e.g. Di55 TRACKZ is Android only
    const top = `${id}-${platform}`;
    const files = [];
    const add = (name, data, mode) => files.push({ name: `${top}/${name}`, data, mode });
    // The app's own files: its project, offline page and config.
    for (const f of ["app.json", "capacitor.config.ts", "package.json", "README.md"])
      if (existsSync(join(app, f))) add(f, readFileSync(join(app, f)));
    for (const f of walk(join(app, "www"), app)) add(f, readFileSync(join(app, f)));
    for (const f of walk(join(app, cfg.project), app)) {
      let data = readFileSync(join(app, f));
      // The libraries sit beside the project in the zip, not three folders up.
      if (f.endsWith("capacitor.settings.gradle") || f.endsWith("capacitor.build.gradle"))
        data = Buffer.from(String(data).replaceAll("../../../node_modules/", "../node_modules/"));
      if (f.endsWith("CapApp-SPM/Package.swift"))
        data = Buffer.from(String(data).replaceAll("../../../../../node_modules/", "../../../node_modules/"));
      const exec = statSync(join(app, f)).mode & 0o111;
      add(f, data, exec ? 0o100755 : 0o100644);
    }
    // The Capacitor libraries this platform needs (the other platform's parts left out).
    for (const dep of deps.filter((d) => d === cfg.native || !/^@capacitor\/(android|ios|core|cli)$/.test(d))) {
      const dir = join(ROOT, "node_modules", dep);
      if (!existsSync(dir)) throw new Error(`missing node_modules/${dep} (run npm install)`);
      for (const f of walk(dir, join(ROOT, "node_modules"), new Set([cfg.other])))
        add(`node_modules/${f}`, readFileSync(join(ROOT, "node_modules", f)));
      // The plugin's JavaScript isn't needed natively, but its package.json is (Capacitor reads it).
    }
    add("BUILD.md", Buffer.from(buildGuide(id, platform)));
    out[`${top}.zip`] = zip(files);
  }
  return out;
}

function buildGuide(id, platform) {
  const app = JSON.parse(readFileSync(join(ROOT, "SUB-APPS", id, "app.json"), "utf8"));
  return platform === "android"
    ? `# ${app.name}: Android (ready to build)

1. Unzip this folder anywhere (keep \`android/\` and \`node_modules/\` side by side).
2. Android Studio → File → Open → \`${id}-android/android\` → let Gradle sync.
3. Test: Run on a phone. Store: Build → Generate Signed App Bundle → Android App Bundle → your
   ${app.shortName} keystore (keep it safe; every update needs the same key) → release.
   The \`.aab\` lands in \`android/app/release/\`. An APK: Build → Build APK(s).

Package ${app.appId}, version ${app.version} (${app.versionCode}). Bump \`versionCode\` in
\`android/app/build.gradle\` for every Play upload.

The app opens the live site (${app.startUrl}) as ${app.name}, so most changes need no new build. This zip
is made from the OG-BOT repo (SUB-APPS/${id}) on every publish.
`
    : `# ${app.name}: iOS (ready to build, on a Mac)

1. Unzip this folder on a Mac (keep \`ios/\` and \`node_modules/\` side by side).
2. Xcode → File → Open → \`${id}-ios/ios/App/App.xcodeproj\` (Swift packages load by themselves).
3. Signing & Capabilities → your team. Bundle id ${app.iosBundleId}.
4. Product → Archive → Distribute App → App Store Connect (an IPA for testing: Distribute → Ad Hoc).

The app opens the live site (${app.startUrl}) as ${app.name}, so most changes need no new build. This zip
is made from the OG-BOT repo (SUB-APPS/${id}) on every publish.
`;
}

/** Writes every sub app's zips into outDir/<id>/repos/. Returns the files written. */
export function packAll(outDir) {
  const written = [];
  for (const e of readdirSync(join(ROOT, "SUB-APPS"), { withFileTypes: true })) {
    if (!e.isDirectory() || !existsSync(join(ROOT, "SUB-APPS", e.name, "package.json"))) continue; // web only
    const dir = join(outDir, e.name, "repos");
    mkdirSync(dir, { recursive: true });
    for (const [name, data] of Object.entries(packSubApp(e.name))) {
      writeFileSync(join(dir, name), data);
      written.push(`${e.name}/repos/${name} (${(data.length / 1048576).toFixed(1)} MB)`);
    }
  }
  return written;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const out = resolve(process.argv[2] ?? join(ROOT, "dist-sub-apps"));
  for (const w of packAll(out)) console.log(w);
}
