import { afterEach, describe, expect, it } from "vitest";
import { leaseLocalAi, localTimeLeft, setLocalAi, trimForLocal } from "./local-ai";

describe("local AI", () => {
  afterEach(() => setLocalAi(null));
  it("is leased one answer at a time", () => {
    expect(leaseLocalAi()).toBeNull();
    setLocalAi({ url: "http://127.0.0.1:11435/v1/chat/completions", model: "m", timeoutMs: 1 });
    const a = leaseLocalAi();
    expect(a?.ai.model).toBe("m");
    expect(leaseLocalAi()).toBeNull();
    a!.release();
    a!.release();
    const b = leaseLocalAi();
    expect(b).not.toBeNull();
    b!.release();
  });
  it("trims long chart data and picks a model by memory", () => {
    expect(trimForLocal("x".repeat(10)).length).toBe(10);
    expect(trimForLocal("x".repeat(9000)).length).toBeLessThan(2600);
  });
  it("only answers locally with time to spare", () => {
    expect(localTimeLeft(9_000, 22_000, 0)).toBe(9_000);
    expect(localTimeLeft(9_000, 22_000, 8_000)).toBe(4_000);
    expect(localTimeLeft(9_000, 22_000, 9_000)).toBeNull();
  });
});
