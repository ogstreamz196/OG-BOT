import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dbSchema, siteFor } from "../../supabase/functions/_shared/db-schema";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));

describe("the song services' database", () => {
  it("is og_bot on the hub and public on Lovable", () => {
    expect(dbSchema("https://zqwngcndkxgxuwqyxihi.supabase.co").schema).toBe("og_bot");
    expect(dbSchema("https://khjoyiqxupykicqnvhlc.supabase.co").schema).toBe("public");
    expect(dbSchema("https://evil.example/zqwngcndkxgxuwqyxihi.supabase.co").schema).toBe("public");
  });
  it("sends song links to our own sites only", () => {
    expect(siteFor("https://beta.ogbot.co.uk")).toBe("https://beta.ogbot.co.uk");
    expect(siteFor("https://evil.example")).toBe("https://ogbot.co.uk");
    expect(siteFor(null, "https://saved.example")).toBe("https://saved.example");
  });
  it("is never left out of a service-role client", () => {
    for (const f of files("supabase/functions")) for (const m of readFileSync(f, "utf8").matchAll(/createClient\(SUPABASE_URL, (?:SERVICE_ROLE|PUBLISHABLE)([^;]*)/g)) expect(`${f} ${m[1]}`).toContain("dbSchema(SUPABASE_URL)");
  });
});
