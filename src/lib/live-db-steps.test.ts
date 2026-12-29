import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// The site's tables are in `public` today and in `og_bot` after the move to the hub, so a database step that goes to
// only one of them breaks the site in the other. These three were first written for the hub alone.
const read = (path: string) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const steps = (sql: string) =>
  sql
    .replace(/^\s*--.*$/gm, "")
    .replace(/^(begin|commit);$/gim, "")
    .replaceAll("og_bot", "public")
    .replace("create table if not exists", "create table")
    .replace("create index if not exists report_alerts_available_at_idx on", "create index on")
    .replace("notify pgrst, 'reload schema';", "")
    .replace(/\s+/g, " ")
    .trim();

it("the live database gets the same steps as the hub", () => {
  const hub = ["11_fulfil_store_checkout", "12_save_age_once", "13_report_alerts"].map((f) =>
    read(`supabase/hub/${f}.sql`),
  );
  const live = read("supabase/migrations/20261228120000_store_age_report_steps.sql");
  expect(steps(live)).toBe(steps(hub.join("\n")));
  expect(live).not.toMatch(/og_bot\./);
});

it("the 0G F0RUM is locked the same way in both", () => {
  const hub = read("supabase/hub/14_forum_lock.sql");
  const live = read("supabase/migrations/20261229120000_forum_lock.sql");
  expect(steps(live)).toBe(steps(hub));
  expect(live).not.toMatch(/og_bot\./);
  // The visitor id is what claims a visitor's winnings: members may never read it.
  expect(live.match(/GRANT SELECT \(([^)]*)\)/)?.[1]).not.toContain("guest_id");
  expect(live).not.toMatch(
    /GRANT[^;]*(INSERT|UPDATE|DELETE|ALL)[^;]*community_messages TO authenticated/,
  );
});
