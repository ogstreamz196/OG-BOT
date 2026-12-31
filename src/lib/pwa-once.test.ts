import { describe, expect, it } from "vitest";
import fs from "node:fs";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { pwaOnce } from "../../vite-pwa-once";

type Env = Parameters<
  NonNullable<Extract<Plugin["applyToEnvironment"], (...a: never[]) => unknown>>
>[0];
const env = (name: string) => ({ name }) as Env;

describe("the service worker is written once per build", () => {
  const plugins = pwaOnce(VitePWA({ strategies: "generateSW" }));
  const build = plugins.find((p) => p.name === "vite-plugin-pwa:build");
  it("only for the browser part, never again after the server has listed its files", () => {
    expect(build?.applyToEnvironment?.(env("client"))).toBe(true);
    expect(build?.applyToEnvironment?.(env("ssr"))).toBe(false);
    expect(build?.applyToEnvironment?.(env("nitro"))).toBe(false);
  });
  it("is what the site's build uses", () => {
    expect(fs.readFileSync("vite.config.ts", "utf8")).toMatch(/pwaOnce\(\s*VitePWA\(/);
  });
});
