// Members can't change the email on their profile (docs/proposed-migrations, protect_profile_email): the server finds
// the owner, and who gets a Telegram note, by it. Only sign-up fills it in, so no code may change it afterwards with the
// member's own database client. If something ever has to, it goes through supabaseAdmin and is added here.
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const PROFILE_WRITE =
  /from\(["']profiles["'](?: as never)?\)\s*\.(update|upsert|insert)\(\s*\{([^}]*)\}/g;

it("only sign-up writes the email on a profile", () => {
  const files = (readdirSync("src", { recursive: true }) as string[])
    .map((f) => `src/${f.replaceAll("\\", "/")}`)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
  const writes = files.flatMap((f) => [
    ...[...readFileSync(f, "utf8").matchAll(PROFILE_WRITE)].map((m) => ({
      f,
      how: m[1],
      email: /(?:^|[\s,])email\s*[,:]/.test(m[2]),
    })),
  ]);
  expect(writes.length).toBeGreaterThan(10); // the search still finds the writes
  expect(writes.filter((w) => w.email).map((w) => `${w.f} ${w.how}`)).toEqual([
    "src/lib/user-bootstrap.functions.ts insert",
  ]);
});
