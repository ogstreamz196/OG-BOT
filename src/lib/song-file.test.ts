import { readFileSync } from "fs";
import { expect, test } from "vitest";
import { isSongsFile } from "./song-file";

const U = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const T = "33333333-3333-4333-8333-333333333333";

test("a song's own files, also when the account was joined to another", () => {
  for (const p of [`${U}/${S}.mp3`, `${T}/${S}.sample.mp3`, `${S}/lyric-full-1.mp4`])
    expect(isSongsFile(S, p)).toBe(true);
});
test("nobody else's song, and nothing outside the songs", () => {
  for (const p of [
    `${U}/${T}.mp3`,
    `insult-videos/${U}/${S}_1.mp4`,
    `${U}/${S}/../${T}.mp3`,
    "",
    null,
  ])
    expect(isSongsFile(S, p)).toBe(false);
});
test("the edge functions use the same rule", () => {
  expect(readFileSync("supabase/functions/_shared/song-file.ts", "utf8")).toBe(
    readFileSync("src/lib/song-file.ts", "utf8"),
  );
});
