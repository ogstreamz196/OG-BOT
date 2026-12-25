import { afterEach, describe, expect, it } from "vitest";
import { schemaName } from "./db-schema";

describe("db schema (leaving Lovable)", () => {
  afterEach(() => {
    delete process.env.DB_SCHEMA;
  });
  it("is public unless told otherwise", () => {
    expect(schemaName()).toBe("public");
  });
  it("follows DB_SCHEMA and refuses odd names", () => {
    process.env.DB_SCHEMA = "og_bot";
    expect(schemaName()).toBe("og_bot");
    process.env.DB_SCHEMA = "og_bot; drop";
    expect(schemaName()).toBe("public");
  });
});
