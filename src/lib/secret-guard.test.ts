import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { holdsSecret } from "./secret-guard";

const x = (n: number) => "aB3".repeat(n).slice(0, n); // made up

describe("private keys and links stay out of the public room", () => {
  it.each([
    ["a bot token", `look 123456789:${x(35)} lol`],
    ["a Stripe key", `sk_live_${x(24)}`],
    ["a Supabase key", `sb_secret_${x(24)}`],
    ["a GitHub key", `ghp_${x(36)}`],
    ["an AI key", `sk-proj-${x(40)}`],
    ["a sign-in token", `eyJ${x(20)}.eyJ${x(20)}.${x(30)}`],
    ["a private key", "-----BEGIN PRIVATE KEY-----"],
    ["a PC's private link", "https://some-odd-words.trycloudflare.com/og"],
    ["a job link", `apps.ogbot.co.uk/j/${x(20)}`],
  ])("stops %s", (_what, text) => expect(holdsSecret(text)).toBe(true));

  it.each([
    "your mum's so slow she needs a loading bar",
    "call me on 07700 900123 at 10:30",
    "score was 12345678:0 to me",
    "https://ogbot.co.uk/forum and youtube.com/watch?v=dQw4w9WgXcQ",
    "sk-ibidi toilet, ask_live_tonight",
  ])("lets ordinary talk through: %s", (text) => expect(holdsSecret(text)).toBe(false));

  it("the forum checks before anything is saved", () => {
    const code = readFileSync("src/lib/community.functions.ts", "utf8");
    const post = code.slice(code.indexOf("export const postCommunityMessage"));
    expect(post.indexOf("holdsSecret(content)")).toBeGreaterThan(0);
    expect(post.indexOf("holdsSecret(content)")).toBeLessThan(post.indexOf(".handler("));
  });
});
