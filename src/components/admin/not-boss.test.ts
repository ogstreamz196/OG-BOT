import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string, only: RegExp) =>
  readdirSync(dir)
    .filter((f) => only.test(f))
    .map((f) => join(dir, f));

describe("Boss pages for someone who isn't the Boss", () => {
  it("send them Home with NotBoss, never a <Navigate> that can go round for ever", () => {
    const pages = [
      ...files("src/routes/_authenticated", /^admin.*\.tsx$/),
      ...files("src/components/admin", /\.tsx$/),
    ];
    expect(pages.length).toBeGreaterThan(20);
    for (const f of pages) expect(readFileSync(f, "utf8"), f).not.toMatch(/<Navigate\s+to="\/"/);
  });
});
