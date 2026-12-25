import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { cleanVersion, crashedOut, parseEnv, pickBuild, toPrune } from "../../tools/site-server/site-server.mjs";

describe("OG B0T SITE SERVER (Intel PC)", () => {
  it("reads site.env: comments, quotes and empty values", () => {
    expect(parseEnv("# hi\nPORT=8787\nA='x y'\nB=\"z\"\nEMPTY=\nbad line\n1X=no\r\nC=a=b")).toEqual({ PORT: "8787", A: "x y", B: "z", C: "a=b" });
  });
  it("finds the build in the release", () => {
    const rel = { assets: [{ name: "intel-site.zip", browser_download_url: "z" }, { name: "intel-site.json", browser_download_url: "j" }] };
    expect(pickBuild(rel)).toEqual({ zip: "z", info: "j" });
    expect(pickBuild({ assets: [{ name: "intel-site.zip", browser_download_url: "z" }] })).toBeNull();
    expect(pickBuild(null)).toBeNull();
  });
  it("only accepts commit-shaped version names", () => {
    expect(cleanVersion("abc1234def00")).toBe("abc1234def00");
    expect(cleanVersion("../etc")).toBeNull();
    expect(cleanVersion(undefined)).toBeNull();
  });
  it("keeps the newest versions and those in use", () => {
    const age: Record<string, number> = { a: 5, b: 4, c: 3, d: 2, e: 1 };
    expect(toPrune(["e", "a", "c", "b", "d"], ["e"], 3, (v) => age[v])).toEqual(["d"]);
  });
  it("rolls back after three crashes in three minutes, only with somewhere to go", () => {
    expect(crashedOut([1000, 2000, 3000], 4000, "old")).toBe(true);
    expect(crashedOut([1000, 2000], 4000, "old")).toBe(false);
    expect(crashedOut([1000, 2000, 3000], 4000, null)).toBe(false);
    expect(crashedOut([0, 1, 2], 10 * 60_000, "old")).toBe(false);
  });
  it("the Intel build and the installer stay in step", () => {
    const wf = fs.readFileSync(".github/workflows/intel-site.yml", "utf8");
    expect(wf).toContain("NITRO_PRESET: node-server");
    expect(wf).toContain("intel-site.zip");
    const setup = fs.readFileSync("tools/site-server/setup.ps1", "utf8");
    expect(setup).toContain("tools/site-server");
    // Secrets never come from the repo: site.env is typed in on the PC.
    expect(fs.readFileSync("tools/site-server/site.env.example", "utf8")).toMatch(/^SUPABASE_SERVICE_ROLE_KEY=$/m);
  });
});
