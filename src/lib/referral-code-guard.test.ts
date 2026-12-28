// Members can't change their own referral code (docs/proposed-migrations, protect_referral_code): whoever holds a code is
// paid for the invites made with it. The database gives every code itself, so no code may write one with the member's own
// database client. If something ever has to, it goes through supabaseAdmin and is added here.
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const PROFILE_WRITE =
  /from\(["']profiles["'](?: as never)?\)\s*\.(?:update|upsert|insert)\(\s*\{([^}]*)\}/g;

it("no code writes a referral code", () => {
  const files = (readdirSync("src", { recursive: true }) as string[])
    .map((f) => `src/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
  const writes = files.flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(PROFILE_WRITE)].map((m) => ({ f, fields: m[1] })),
  );
  expect(writes.length).toBeGreaterThan(10); // the search still finds the writes
  expect(writes.filter((w) => /\breferral_code\b/.test(w.fields)).map((w) => w.f)).toEqual([]);
});
