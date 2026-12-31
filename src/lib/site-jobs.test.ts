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
import { isLive, siteJobs } from "./site-jobs.server";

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
  it("don't start without the token", async () => {
    state.token = null;
    await expect(siteJobs(async () => new Response(null), true)).rejects.toThrow("token");
  });
});
