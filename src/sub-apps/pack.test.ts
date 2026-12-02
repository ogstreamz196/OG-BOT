import { describe, expect, it } from "vitest";
import { inflateRawSync } from "node:zlib";
import { packSubApp } from "../../scripts/sub-apps/pack.mjs";

/** The files in a zip made by pack.mjs (name -> contents). */
function unzip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const method = buf.readUInt16LE(p + 8);
    const size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const name = buf.toString("utf8", p + 30, p + 30 + nameLen);
    const body = buf.subarray(p + 30 + nameLen, p + 30 + nameLen + size);
    out.set(name, method === 8 ? inflateRawSync(body) : Buffer.from(body));
    p += 30 + nameLen + size;
  }
  return out;
}

describe("the ready-to-build app zips (OG VAULT > APP REPOS)", () => {
  const zips = packSubApp("roast-tracks") as Record<string, Buffer>;

  it("Android: the project and its libraries side by side, paths pointing inside the zip", () => {
    const files = unzip(zips["roast-tracks-android.zip"]);
    const settings = String(files.get("roast-tracks-android/android/capacitor.settings.gradle"));
    expect(settings).toContain("'../node_modules/@capacitor/android/capacitor'");
    expect(settings).not.toContain("../../../node_modules");
    for (const m of settings.matchAll(/new File\('\.\.\/(node_modules\/[^']+)'\)/g))
      expect([...files.keys()].some((f) => f.startsWith(`roast-tracks-android/${m[1]}/`))).toBe(true);
    expect(files.has("roast-tracks-android/android/gradlew")).toBe(true);
    expect(files.has("roast-tracks-android/BUILD.md")).toBe(true);
    expect([...files.keys()].some((f) => /\/build\//.test(f) || f.endsWith("local.properties"))).toBe(false);
  });

  it("iOS: the Xcode project and its Swift packages, paths pointing inside the zip", () => {
    const files = unzip(zips["roast-tracks-ios.zip"]);
    const pkg = String(files.get("roast-tracks-ios/ios/App/CapApp-SPM/Package.swift"));
    expect(pkg).not.toContain("../../../../../node_modules");
    for (const m of pkg.matchAll(/path: "\.\.\/\.\.\/\.\.\/(node_modules\/[^"]+)"/g))
      expect(files.has(`roast-tracks-ios/${m[1]}/Package.swift`)).toBe(true);
    expect(files.has("roast-tracks-ios/ios/App/App.xcodeproj/project.pbxproj")).toBe(true);
  });
});
