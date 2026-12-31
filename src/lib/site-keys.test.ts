import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { answerSiteKeys, envFile, mark, withKeys } from "./site-keys.server";

// Made-up values only.
const SK = "sk_live_madeup0123456789abcdef";
const WH = "whsec_madeup0123456789abcdef";
const nonce = "n".repeat(42);
const id = "00000000-0000-4000-8000-000000000001";
function site() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "og-site-"));
  const cwd = path.join(home, "versions", "abc1234");
  fs.mkdirSync(cwd, { recursive: true });
  fs.writeFileSync(path.join(home, "site-server.mjs"), "");
  const file = path.join(home, "site.env");
  fs.writeFileSync(file, "# note\r\nPORT=8787\r\nSTRIPE_SECRET_KEY=\r\nOTHER=stay\r\n");
  return { cwd, file };
}
function setup(approved: unknown, stripe = 200) {
  const asked: string[] = [];
  const get = (async (url: string) => {
    asked.push(url);
    return url.includes("stripe.com") ? new Response("{}", { status: stripe }) : Response.json(approved);
  }) as unknown as typeof fetch;
  const restart = vi.fn();
  const { file } = site();
  const before = fs.readFileSync(file, "utf8");
  const post = (keys: unknown, more: object = {}, body: object = {}) =>
    answerSiteKeys(
      new Request("https://ogbot.co.uk/api/public/site-keys", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ id, nonce, keys, ...body }) }),
      { get, restart, file, up: 999, owner: async () => true, ...more },
    );
  return { asked, restart, file, post, same: () => fs.readFileSync(file, "utf8") === before };
}
const rows = [
  { name: "STRIPE_SECRET_KEY", value: SK },
  { name: "STRIPE_WEBHOOK_SECRET", value: WH },
];

describe("keys sent to the website", () => {
  it("saves exactly what was approved, keeps the rest, and starts again", async () => {
    const s = setup(mark(nonce, rows));
    const r = await s.post([...rows].reverse());
    const said = await r.text();
    expect(r.status).toBe(200);
    expect(said).not.toContain("madeup");
    expect(fs.readFileSync(s.file, "utf8")).toBe(`# note\r\nPORT=8787\r\nSTRIPE_SECRET_KEY=${SK}\r\nOTHER=stay\r\nSTRIPE_WEBHOOK_SECRET=${WH}\r\n`);
    expect(s.restart).toHaveBeenCalledOnce();
  });
  it("changes nothing for another value, no approval, or a real public key", async () => {
    for (const ok of [null, mark(nonce, [rows[0]!]), mark("m".repeat(42), rows), "BA" + "a".repeat(85)]) {
      const s = setup(ok);
      expect((await s.post(rows)).status).toBe(403);
      expect(s.same()).toBe(true);
      expect(s.restart).not.toHaveBeenCalled();
    }
    expect(mark(nonce, rows)).toMatch(/^B_[\w-]{85}$/); // fits the approval's own check
  });
  it("makes the same mark as OG Messenger", () => {
    // The same line stands in og-messenger's site-keys.test.ts.
    expect(mark(nonce, [{ name: "B", value: "2é" }, { name: "A", value: "1" }])).toBe("B_qqF5UkcoKdnQaYerperzEAPtzn3K6HZ02V20NoijBPQnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn");
  });
  it("only for the owner, only on the Intel, and not right after a start", async () => {
    const s = setup(mark(nonce, rows));
    expect((await s.post(rows, { owner: async () => false })).status).toBe(401);
    expect((await s.post(rows, { owner: async () => "down" })).status).toBe(502);
    expect((await s.post(rows, { file: null })).status).toBe(409);
    expect((await s.post(rows, { up: 5 })).status).toBe(429);
    expect(s.asked).toHaveLength(0);
    expect(s.same()).toBe(true);
  });
  it("refuses other names, wrong shapes and sneaky lines before using the approval", async () => {
    const s = setup(mark(nonce, rows));
    for (const keys of [[], [null], [{ name: "SUPABASE_SERVICE_ROLE_KEY", value: SK }], [{ name: "toString", value: SK }], [{ name: "STRIPE_SECRET_KEY", value: WH }], [{ name: "STRIPE_SECRET_KEY", value: `${SK}\nPORT=1` }], [rows[0], rows[0]]])
      expect((await s.post(keys)).status).toBe(400);
    expect((await s.post(rows, {}, { nonce: "x" })).status).toBe(400);
    expect(s.asked).toHaveLength(0);
    for (const code of [401, 403, 500]) {
      const t = setup(mark(nonce, rows), code);
      expect((await t.post(rows)).status).toBe(400);
      expect(t.asked.some((u) => u.includes("key_move_take"))).toBe(false);
      expect(t.same()).toBe(true);
    }
  });
  it("says which names it has, never a value", async () => {
    const r = await answerSiteKeys(new Request("https://x/", { headers: { authorization: "Bearer t" } }), { owner: async () => true, file: "x", env: { STRIPE_SECRET_KEY: SK, SUNO_API_KEY: " " } });
    expect(await r.json()).toEqual({ here: true, has: ["STRIPE_SECRET_KEY"] });
  });
  it("finds site.env only from the site server's own folders, and drops a second line", () => {
    const { cwd, file } = site();
    expect(envFile(cwd)).toBe(file);
    expect(envFile(os.tmpdir())).toBeNull();
    expect(withKeys("A=1\nSUNO_API_KEY=a\nSUNO_API_KEY=b", [{ name: "SUNO_API_KEY", value: "c" }])).toBe("A=1\nSUNO_API_KEY=c\n");
  });
});
