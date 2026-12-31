import { afterEach, describe, expect, it, vi } from "vitest";
import { aiChatTarget } from "./ai-endpoint.server";

const NAMES = ["PAID_GEMINI_F196", "GEMINI_API_KEY", "OG_HUB_SERVICE_KEY", "POLLINATIONS_NO_KEY"];
describe("is there any AI to answer with", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("says yes with only the hub's free keys, as on the Intel", () => {
    for (const n of NAMES) vi.stubEnv(n, "");
    vi.stubEnv("OG_HUB_SERVICE_KEY", "test-hub-key");
    expect(aiChatTarget("a-member")?.free).toBe(true);
  });
  it("still puts the paid one first when it's there", () => {
    vi.stubEnv("PAID_GEMINI_F196", "test-paid-key");
    expect(aiChatTarget("a-member")?.free).toBeUndefined();
  });
});
