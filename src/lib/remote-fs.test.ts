import { describe, expect, it } from "vitest";
import {
  parseCommand,
  parseResult,
  prettySize,
  safeName,
  safeRel,
  sortedEntries,
} from "./remote-fs";

describe("safeRel: the path jail", () => {
  it("keeps clean relative paths", () => {
    expect(safeRel("")).toBe("");
    expect(safeRel("/")).toBe("");
    expect(safeRel("photos")).toBe("photos");
    expect(safeRel("a/b/c.txt")).toBe("a/b/c.txt");
    expect(safeRel("a\\b\\c.txt")).toBe("a/b/c.txt"); // Windows slashes
    expect(safeRel("a//b/./c")).toBe("a/b/c"); // collapses
  });
  it("refuses anything that could escape the base", () => {
    for (const bad of [
      "..",
      "../x",
      "a/../../etc/passwd",
      "/etc/passwd",
      "C:/Windows",
      "c:\\Windows",
      "//server/share",
      "~",
      "~/secrets",
      "a/\u0000/b",
    ]) {
      expect(safeRel(bad), bad).toBeNull();
    }
    expect(safeRel(123)).toBeNull();
    expect(safeRel("x".repeat(2000))).toBeNull();
  });
});

describe("safeName", () => {
  it("accepts a plain name, rejects separators and dot names", () => {
    expect(safeName("new folder")).toBe("new folder");
    expect(safeName("a/b")).toBeNull();
    expect(safeName("..")).toBeNull();
    expect(safeName("")).toBeNull();
  });
});

describe("parseCommand", () => {
  it("accepts a valid list command", () => {
    expect(parseCommand({ id: "c1", op: "list", path: "photos" })).toEqual({
      id: "c1",
      op: "list",
      path: "photos",
    });
  });
  it("needs a https url for get/put and a valid 'to' for rename", () => {
    expect(parseCommand({ id: "c1", op: "get", path: "a.txt" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "get", path: "a.txt", url: "https://x/y" })).toMatchObject({
      op: "get",
      url: "https://x/y",
    });
    expect(parseCommand({ id: "c1", op: "get", path: "a.txt", url: "http://x" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "rename", path: "a.txt" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "rename", path: "a.txt", to: "../b" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "rename", path: "a.txt", to: "b.txt" })).toMatchObject({
      to: "b.txt",
    });
  });
  it("rejects a bad op, id or escaping path", () => {
    expect(parseCommand({ id: "c1", op: "exec", path: "" })).toBeNull();
    expect(parseCommand({ id: "bad id!", op: "list", path: "" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "list", path: "../x" })).toBeNull();
  });
});

describe("sortedEntries and prettySize", () => {
  it("folders first, then files, each A→Z", () => {
    const got = sortedEntries([
      { name: "b.txt", dir: false, size: 1, at: "" },
      { name: "zed", dir: true, size: 0, at: "" },
      { name: "a.txt", dir: false, size: 1, at: "" },
      { name: "alpha", dir: true, size: 0, at: "" },
    ]).map((e) => e.name);
    expect(got).toEqual(["alpha", "zed", "a.txt", "b.txt"]);
  });
  it("prints sizes", () => {
    expect(prettySize(512)).toBe("512 B");
    expect(prettySize(2 * 1024 * 1024)).toBe("2.0 MB");
    expect(prettySize(-1)).toBe("");
  });
});

describe("parseResult", () => {
  it("keeps a clean listing and bounds it", () => {
    const r = parseResult({
      id: "c1",
      ok: true,
      op: "list",
      path: "photos",
      entries: [
        { name: "a.txt", dir: false, size: 10, at: "2026-12-06" },
        { name: "sub", dir: true, size: 0, at: "" },
        { name: "bad/slash", dir: false, size: 1, at: "" },
        { name: "", dir: false, size: 1, at: "" },
        { name: "neg", dir: false, size: -5, at: "" },
      ],
    });
    expect(r).toMatchObject({ id: "c1", ok: true, op: "list", path: "photos" });
    const names = (r as { entries: { name: string; size: number }[] }).entries.map((e) => e.name);
    expect(names).toEqual(["a.txt", "sub", "neg"]); // bad/slash and empty dropped
    expect((r as { entries: { size: number }[] }).entries[2].size).toBe(0); // negative clamped
  });
  it("keeps an ok and an error result", () => {
    expect(parseResult({ id: "c2", ok: true, op: "put" })).toEqual({
      id: "c2",
      ok: true,
      op: "put",
    });
    expect(parseResult({ id: "c3", ok: false, error: "nope" })).toEqual({
      id: "c3",
      ok: false,
      error: "nope",
    });
  });
  it("rejects a bad id, op or escaping listing path", () => {
    expect(parseResult({ id: "bad!", ok: true, op: "list", path: "" })).toBeNull();
    expect(parseResult({ id: "c1", ok: true, op: "exec" })).toBeNull();
    expect(parseResult({ id: "c1", ok: true, op: "list", path: "../x", entries: [] })).toBeNull();
    expect(parseResult(null)).toBeNull();
  });
});
