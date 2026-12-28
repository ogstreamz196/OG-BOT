// Members can't change their linked Telegram in the database (docs/proposed-migrations, protect_telegram_link): a write
// from the browser, or with the member's own database client, would quietly do nothing. So every write to these columns
// must sit in one of these server files, which use the service role. A new one belongs here only if it does too.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SERVER_WRITERS = [
  "src/lib/admin-merge-accounts.functions.ts",
  "src/lib/sign-in-tracking.functions.ts",
  "src/lib/telegram-admin.functions.ts",
  "src/lib/telegram-connect.server.ts",
  "src/lib/telegram-link-token.ts",
  "src/lib/telegram-unlink.server.ts",
  "src/routes/api/public/telegram/webhook.ts",
  "src/routes/api/public/vault-signin.ts",
];
const WRITE =
  /\.(?:update|upsert|insert)\(\s*(?:CLEARED|\{[^}]*\btelegram_(?:chat_id|link_token|linked_at)\s*:)/;

describe("linked Telegram details", () => {
  it("are only written by server code", () => {
    const writers = (readdirSync("src", { recursive: true }) as string[])
      .map((f) => `src/${f.replaceAll("\\", "/")}`)
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$|integrations\/supabase\/types/.test(f))
      .filter((f) => WRITE.test(readFileSync(f, "utf8")))
      .sort();
    expect(writers).toEqual(SERVER_WRITERS);
  });

  it("are never written with the member's own database client", () => {
    for (const f of SERVER_WRITERS) {
      const code = readFileSync(f, "utf8");
      expect(code, f).not.toMatch(
        /context\.supabase(?: as any\))?\s*\.from\(["']profiles["']\)\s*\.(?:update|upsert)/,
      );
      expect(code, f).not.toMatch(/from ["']@\/integrations\/supabase\/client["']/);
    }
  });
});
