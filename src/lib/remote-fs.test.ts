import { describe, expect, it } from "vitest";
import {
  cleanPath,
  parseCommand,
  parseResult,
  pathCrumbs,
  prettySize,
  safeName,
  sortedEntries,
} from "./remote-fs";

describe("cleanPath", () => {
  it("keeps absolute paths and the drive-list root", () => {
    expect(cleanPath("")).toBe("");
    expect(cleanPath("/")).toBe("");
    expect(cleanPath("C:\\Users\\me\\Downloads")).toBe("C:\\Users\\me\\Downloads");
    expect(cleanPath("/home/me/photos")).toBe("/home/me/photos");
    expect(cleanPath("  D:\\OG  ")).toBe("D:\\OG");
  });
  it("rejects control characters, non-strings and absurd lengths", () => {
    expect(cleanPath("a\u0000b")).toBeNull();
    expect(cleanPath("a\tb")).toBeNull();
    expect(cleanPath(123)).toBeNull();
    expect(cleanPath("x".repeat(5000))).toBeNull();
  });
});

describe("safeName", () => {
  it("accepts a plain name, rejects separators, drive colon and dot names", () => {
    expect(safeName("new folder")).toBe("new folder");
    expect(safeName("a/b")).toBeNull();
    expect(safeName("a\\b")).toBeNull();
    expect(safeName("C:")).toBeNull();
    expect(safeName("..")).toBeNull();
    expect(safeName("")).toBeNull();
  });
});

describe("parseCommand", () => {
  it("accepts a list of a folder and of the drive root", () => {
    expect(parseCommand({ id: "c1", op: "list", path: "C:\\Users" })).toEqual({
      id: "c1",
      op: "list",
      path: "C:\\Users",
    });
    expect(parseCommand({ id: "c2", op: "list", path: "" })).toEqual({
      id: "c2",
      op: "list",
      path: "",
    });
  });
  it("needs a real target for anything but list", () => {
    expect(parseCommand({ id: "c1", op: "delete", path: "" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "mkdir", path: "C:\\OG" })).toBeNull(); // no name
    expect(parseCommand({ id: "c1", op: "mkdir", path: "C:\\OG", name: "sub" })).toMatchObject({
      name: "sub",
    });
    expect(parseCommand({ id: "c1", op: "mkdir", path: "C:\\OG", name: "a/b" })).toBeNull();
  });
  it("needs an https url for get/put, a name for put, and a 'to' for rename", () => {
    expect(parseCommand({ id: "c1", op: "get", path: "a.txt" })).toBeNull();
    expect(
      parseCommand({ id: "c1", op: "get", path: "C:\\a.txt", url: "https://x/y" }),
    ).toMatchObject({
      op: "get",
      url: "https://x/y",
    });
    expect(parseCommand({ id: "c1", op: "get", path: "C:\\a.txt", url: "http://x" })).toBeNull();
    expect(parseCommand({ id: "c1", op: "put", path: "C:\\OG", url: "https://x/y" })).toBeNull(); // no name
    expect(
      parseCommand({ id: "c1", op: "put", path: "C:\\OG", name: "f.bin", url: "https://x/y" }),
    ).toMatchObject({ op: "put", name: "f.bin", url: "https://x/y" });
    expect(parseCommand({ id: "c1", op: "rename", path: "C:\\a.txt" })).toBeNull();
    expect(
      parseCommand({ id: "c1", op: "rename", path: "C:\\a.txt", to: "C:\\b.txt" }),
    ).toMatchObject({ to: "C:\\b.txt" });
  });
  it("rejects a bad op or id", () => {
    expect(parseCommand({ id: "c1", op: "exec", path: "" })).toBeNull();
    expect(parseCommand({ id: "bad id!", op: "list", path: "" })).toBeNull();
  });
});

describe("parseResult", () => {
  it("keeps a clean listing and bounds it", () => {
    const r = parseResult({
      id: "c1",
      ok: true,
      op: "list",
      path: "C:\\OG",
      entries: [
        { name: "a.txt", dir: false, size: 10, at: "2026-12-06", path: "C:\\OG\\a.txt" },
        { name: "sub", dir: true, size: 0, at: "", path: "C:\\OG\\sub" },
        { name: "nopath", dir: false, size: 1, at: "" },
        { name: "neg", dir: false, size: -5, at: "", path: "C:\\OG\\neg" },
      ],
    });
    expect(r).toMatchObject({ id: "c1", ok: true, op: "list", path: "C:\\OG" });
    const names = (r as { entries: { name: string; size: number }[] }).entries.map((e) => e.name);
    expect(names).toEqual(["a.txt", "sub", "neg"]); // the entry with no path is dropped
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
  it("rejects a bad id or op", () => {
    expect(parseResult({ id: "bad!", ok: true, op: "list", path: "" })).toBeNull();
    expect(parseResult({ id: "c1", ok: true, op: "exec" })).toBeNull();
    expect(parseResult(null)).toBeNull();
  });
});

describe("sortedEntries and prettySize", () => {
  it("folders first, then files, each A→Z", () => {
    const got = sortedEntries([
      { name: "b.txt", dir: false, size: 1, at: "", path: "x/b.txt" },
      { name: "zed", dir: true, size: 0, at: "", path: "x/zed" },
      { name: "a.txt", dir: false, size: 1, at: "", path: "x/a.txt" },
      { name: "alpha", dir: true, size: 0, at: "", path: "x/alpha" },
    ]).map((e) => e.name);
    expect(got).toEqual(["alpha", "zed", "a.txt", "b.txt"]);
  });
  it("prints sizes", () => {
    expect(prettySize(512)).toBe("512 B");
    expect(prettySize(2 * 1024 * 1024)).toBe("2.0 MB");
    expect(prettySize(-1)).toBe("");
  });
});

describe("pathCrumbs", () => {
  it("breaks a Windows path into drive then folders", () => {
    expect(pathCrumbs("C:\\Users\\me\\Downloads")).toEqual([
      { label: "C:", path: "C:\\" },
      { label: "Users", path: "C:\\Users" },
      { label: "me", path: "C:\\Users\\me" },
      { label: "Downloads", path: "C:\\Users\\me\\Downloads" },
    ]);
  });
  it("breaks a POSIX path", () => {
    expect(pathCrumbs("/home/me/pics")).toEqual([
      { label: "home", path: "/home" },
      { label: "me", path: "/home/me" },
      { label: "pics", path: "/home/me/pics" },
    ]);
    expect(pathCrumbs("")).toEqual([]);
  });
});
