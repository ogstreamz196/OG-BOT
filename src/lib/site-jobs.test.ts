import { beforeEach, describe, expect, it, vi } from "vitest";

const state = { members: [{ id: "m1" }], rpc: vi.fn(async () => ({ error: null })), token: "tok" as string | null };
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: (n: string) => (state.rpc as unknown as (n: string) => unknown)(n),
    from: (t: string) => {
      const q: Record<string, unknown> = {};
      for (const k of ["select", "eq", "is", "gt"]) q[k] = () => q;
      q.maybeSingle = async () => ({ data: state.token ? { token: state.token } : null, error: null });
      q.limit = async () => ({ data: t === "profiles" ? state.members : [], error: null });
      return q;
    },
  },
}));
const keep = vi.hoisted(() => vi.fn(async () => "1 checked"));
vi.mock("./webhook-keeper.server", () => ({ maybeKeepWebhooks: keep }));
const warm = vi.hoisted(() => vi.fn(async () => "awake"));
vi.mock("./local-foul.server", () => ({ warmLocalFoul: warm }));
import { engineHeld, fromWww, isLive, siteJobs } from "./site-jobs.server";

beforeEach(() => {
  state.token = "tok";
  state.rpc.mockClear();
});
describe("the site's own timed jobs", () => {
  it("run on the live address of the Intel's copy only", () => {
    expect(isLive("ogbot.co.uk", "og_bot")).toBe(true);
    expect(isLive("www.ogbot.co.uk:443", "og_bot")).toBe(true);
    for (const h of ["beta.ogbot.co.uk", "127.0.0.1:8787", "evil-ogbot.co.uk", null]) expect(isLive(h, "og_bot")).toBe(false);
    expect(isLive("ogbot.co.uk", "public")).toBe(false);
  });
  it("never tell the signal engine to restart, unless switched on", () => {
    expect(engineHeld("og_bot", undefined)).toBe(true);
    expect(engineHeld("og_bot", "on")).toBe(false);
    expect(engineHeld("public", undefined)).toBe(false);
  });
  it("send www pages to the main address, and leave calls alone", () => {
    expect(fromWww("www.ogbot.co.uk", "GET", "http://www.ogbot.co.uk/track/1?a=b")).toBe("https://ogbot.co.uk/track/1?a=b");
    expect(fromWww("www.ogbot.co.uk", "GET", "http://x//evil.example")).toBe("https://ogbot.co.uk//evil.example");
    expect(fromWww("www.ogbot.co.uk", "GET", "http://x/api/public/copy-feed")).toBeNull();
    expect(fromWww("www.ogbot.co.uk", "POST", "http://x/home")).toBeNull();
    expect(fromWww("ogbot.co.uk", "GET", "http://x/home")).toBeNull();
  });
  it("carry on when one fails, and clear ended VIP roles once an hour", async () => {
    const asked: string[] = [];
    const ask = async (path: string, token: string, body: unknown) => {
      asked.push(`${path} ${token} ${JSON.stringify(body)}`);
      return new Response(null, { status: path.includes("sports") ? 500 : 200 });
    };
    expect(await siteJobs(ask, false)).toEqual(["reminders"]);
    expect(asked).toEqual(['/api/public/new-user-alert tok {"user_id":"m1"}', "/api/public/sports-guide-reminders tok {}", "/api/public/suno-retry tok {}"]);
    expect(state.rpc).not.toHaveBeenCalled();
    await siteJobs(ask, true);
    expect(state.rpc).toHaveBeenCalledWith("purge_expired_vip_roles");
  });
  it("keep Telegram connected, and say when a bot stays down", async () => {
    const ok = async () => new Response(null);
    keep.mockClear();
    expect(await siteJobs(ok, false)).toEqual([]);
    expect(keep).toHaveBeenCalledTimes(1);
    keep.mockResolvedValueOnce("1 checked; still down: OG B0T");
    expect(await siteJobs(ok, false)).toEqual(["telegram"]);
  });
  it("keep the Intel's savage model awake, and say when it doesn't answer", async () => {
    const ok = async () => new Response(null);
    warm.mockClear();
    expect(await siteJobs(ok, false)).toEqual([]);
    expect(warm).toHaveBeenCalledTimes(1);
    warm.mockResolvedValueOnce("no answer");
    expect(await siteJobs(ok, false)).toEqual(["savage model"]);
  });
  it("don't start without the token", async () => {
    state.token = null;
    await expect(siteJobs(async () => new Response(null), true)).rejects.toThrow("token");
  });
});
