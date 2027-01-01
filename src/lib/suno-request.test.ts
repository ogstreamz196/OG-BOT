import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { songSeconds, sunoRequest } from "../../supabase/functions/_shared/suno-request";

const old = {
  prompt: "[Verse]\nWords",
  style: "UK drill",
  title: "T",
  customMode: true,
  instrumental: false,
  usesUploadedBeat: false,
  previous: { audio_path: "x" },
  model: "V5",
  negativeTags: "lo-fi",
  callBackUrl: "https://cb",
};

describe("what the music engine is asked for", () => {
  it("brings a request saved on the old model up to V6.1, with a length", () => {
    expect(sunoRequest(old, 180)).toEqual({
      lyrics: "[Verse]\nWords",
      style: "UK drill",
      title: "T",
      customMode: true,
      instrumental: false,
      model: "V6_1",
      negativeTags: "lo-fi",
      callBackUrl: "https://cb",
      duration: 190,
    });
  });
  it("always sends a length it accepts", () => {
    expect(songSeconds(240)).toBe(250);
    expect(songSeconds(600)).toBe(360);
    for (const odd of [undefined, null, "x", 0, -5]) expect(songSeconds(odd)).toBe(190);
  });
  it("an uploaded beat sets its own length", () => {
    const r = sunoRequest({ ...old, duration: 190, uploadUrl: "https://beat" }, 180);
    expect(r).not.toHaveProperty("duration");
    expect(r.uploadUrl).toBe("https://beat");
  });
  it("only an idea: goes with a style and without the full request's fields", () => {
    expect(
      sunoRequest({ ...old, prompt: "a happy song", style: undefined, customMode: false }, 180),
    ).toEqual({
      prompt: "a happy song",
      style: "a happy song",
      customMode: false,
      instrumental: false,
      model: "V6_1",
      callBackUrl: "https://cb",
    });
  });
  it("keeps within the engine's limits", () => {
    const r = sunoRequest({
      ...old,
      prompt: "a".repeat(6000),
      style: "b".repeat(1200),
      title: "c".repeat(99),
    });
    expect([r.lyrics, r.style, r.title].map((t) => String(t).length)).toEqual([5000, 1000, 80]);
  });
  it("nothing names a model of its own", () => {
    for (const f of [
      "supabase/functions/suno-generate/index.ts",
      "supabase/functions/admin-reprocess/index.ts",
      "src/lib/suno-auto-retry.server.ts",
    ]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain("sunoRequest(");
      expect(src).not.toMatch(/["']V\d/);
    }
  });
});
