import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Files first uploaded in Lovable were served by its host at /__l5e/. The Intel's site has no such host, so each one lives in public/.
const pointers = import.meta.glob<{ url: string; size: number }>("../**/*.asset.json", {
  eager: true,
  import: "default",
});

describe("files from the old host", () => {
  it("are all in public/, complete", () => {
    expect(Object.keys(pointers).length).toBeGreaterThan(10);
    for (const { url, size } of Object.values(pointers)) {
      expect(existsSync(`public${url}`), url).toBe(true);
      expect(statSync(`public${url}`).size, url).toBe(size);
    }
  });
});
