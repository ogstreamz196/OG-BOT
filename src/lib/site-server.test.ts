import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { KEY_NAME, cleanVersion, crashedOut, parseEnv, releaseFile, siteEnv, toPrune } from "../../tools/site-server/site-server.mjs";

describe("OG B0T SITE SERVER (Intel PC)", () => {
  it("reads site.env: comments, quotes and empty values", () => {
    expect(parseEnv("# hi\nPORT=8787\nA='x y'\nB=\"z\"\nEMPTY=\nbad line\n1X=no\r\nC=a=b")).toEqual({ PORT: "8787", A: "x y", B: "z", C: "a=b" });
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
  it("downloads through the GitHub API with a key, so a private repo works", async () => {
    const asked: { url: string; auth: string | null }[] = [];
    const get = async (url: string, init?: RequestInit) => {
      asked.push({ url, auth: new Headers(init?.headers).get("authorization") });
      return url.includes("/tags/") ? Response.json({ assets: [{ id: 7, name: "intel-site.json" }] }) : new Response("ok");
    };
    expect(await (await releaseFile("intel-site.json", { key: "k", get })).text()).toBe("ok");
    const api = "https://api.github.com/repos/ogstreamz196/OG-BOT/releases";
    expect(asked).toEqual([
      { url: `${api}/tags/intel-site`, auth: "Bearer k" },
      { url: `${api}/assets/7`, auth: "Bearer k" },
    ]);
    await expect(releaseFile("missing.zip", { key: "k", get })).rejects.toThrow("isn't in the release");
  });
  it("without a key uses the public link and says what is missing", async () => {
    const asked: { url: string; auth: string | null }[] = [];
    const get = async (url: string, init?: RequestInit) => {
      asked.push({ url, auth: new Headers(init?.headers).get("authorization") });
      return new Response("", { status: 404 });
    };
    await expect(releaseFile("intel-site.json", { get })).rejects.toThrow(KEY_NAME);
    expect(asked).toEqual([{ url: "https://github.com/ogstreamz196/OG-BOT/releases/download/intel-site/intel-site.json", auth: null }]);
    await expect(releaseFile("intel-site.json", { key: "bad", get })).rejects.toThrow("refused the update key");
  });
  it("never sends the key to a test address or the website", async () => {
    let auth: string | null = "unset";
    const get = async (_url: string, init?: RequestInit) => {
      auth = new Headers(init?.headers).get("authorization");
      return new Response("ok");
    };
    await releaseFile("intel-site.json", { key: "k", base: "http://127.0.0.1:1", get });
    expect(auth).toBeNull();
    expect(siteEnv({ A: "1", [KEY_NAME]: "k" })).toEqual({ A: "1" });
  });
  it("the Intel build and the installer stay in step", () => {
    const wf = fs.readFileSync(".github/workflows/intel-site.yml", "utf8");
    expect(wf).toContain("NITRO_PRESET: node-server");
    expect(wf).toContain("intel-site.zip");
    const setup = fs.readFileSync("tools/site-server/setup.ps1", "utf8");
    expect(setup).toContain("tools/site-server");
    // A private repo has no public files: setup must use the copies next to it.
    expect(setup + fs.readFileSync("tools/site-server/INSTALL-OG-SITE.bat", "utf8")).not.toContain("raw.githubusercontent.com");
    // Secrets never come from the repo: site.env is typed in on the PC.
    expect(fs.readFileSync("tools/site-server/site.env.example", "utf8")).toMatch(/^SUPABASE_SERVICE_ROLE_KEY=$/m);
  });
});
