import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { BACKUP_TABLES, nextSweep } from "./hub-backup";

describe("the live backup copy (the Boss, 2026-12-04)", () => {
  test("every table in the database is backed up, each once", () => {
    const types = readFileSync(`${process.cwd()}/src/integrations/supabase/types.ts`, "utf8");
    const tablesBlock = types.split("Tables: {")[1].split("Views: {")[0];
    const names = [...tablesBlock.matchAll(/^ {6}(\w+): \{$/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(50);
    const listed = BACKUP_TABLES.map((t) => t.name);
    expect(new Set(listed).size).toBe(listed.length);
    for (const n of names) expect(listed, n).toContain(n);
  });

  test("each table has something to follow and a key to sweep by", () => {
    for (const t of BACKUP_TABLES) {
      expect(t.cursors.length, t.name).toBeGreaterThan(0);
      expect(t.pk.length, t.name).toBeGreaterThan(0);
    }
  });

  test("the sweep goes page by page, then on to the next table, and round again", () => {
    expect(nextSweep({ i: 3, offset: 0 }, 1000, 1000, 80)).toEqual({ i: 3, offset: 1000 });
    expect(nextSweep({ i: 3, offset: 1000 }, 12, 1000, 80)).toEqual({ i: 4, offset: 0 });
    expect(nextSweep({ i: 79, offset: 0 }, 0, 1000, 80)).toEqual({ i: 0, offset: 0 });
  });
});
