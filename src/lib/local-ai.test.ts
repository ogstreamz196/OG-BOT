import { afterEach, describe, expect, it } from "vitest";
import { LOCAL_MODEL, leaseLocalAi, localTimeLeft, setLocalAi, trimForLocal } from "./local-ai";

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

describe("the graphics-card PC's seat (the Boss, 2026-12-13)", () => {
  it("looks only at the home network's other addresses", async () => {
    const { lanNeighbours } = await import("./local-ai");
    const n = lanNeighbours("192.168.50.200");
    expect(n).toHaveLength(253);
    expect(n).not.toContain("192.168.50.200");
    expect(n[0]).toBe("192.168.50.1");
    expect(lanNeighbours("8.8.8.8")).toEqual([]);
    expect(lanNeighbours(undefined)).toEqual([]);
  });
  it("gives the graphics card the first seat, then the PC's own model, one answer each", async () => {
    const { setGpuAi, setLocalAi, leaseLocalAi } = await import("./local-ai");
    setLocalAi({ url: "pc", model: "small", timeoutMs: 1 });
    setGpuAi({ url: "gpu", model: "big", timeoutMs: 1 });
    const a = leaseLocalAi();
    const b = leaseLocalAi();
    expect(a?.ai.name).toBe("gpu");
    expect(b?.ai.url).toBe("pc");
    expect(leaseLocalAi()).toBeNull();
    a?.release();
    expect(leaseLocalAi()?.ai.name).toBe("gpu");
    setGpuAi(null);
    setLocalAi(null);
  });
});

describe("the graphics-card PC from anywhere (the Boss, 2026-12-13)", () => {
  it("lists only online machines on the Boss's Tailscale network", async () => {
    const { tailnetPeers } = await import("./local-ai");
    const status = JSON.stringify({
      Peer: {
        a: { Online: true, TailscaleIPs: ["100.101.1.2", "fd7a:115c::1"] },
        b: { Online: false, TailscaleIPs: ["100.101.1.3"] },
      },
    });
    expect(tailnetPeers(status)).toEqual(["100.101.1.2"]);
    expect(tailnetPeers("not json")).toEqual([]);
  });
});

describe("the engine shares the OFFLINE FORGE's AI", () => {
  it("uses the Forge's runner only when it already has the engine's model", async () => {
    const { hasModel, FORGE_BASE } = await import("../../tools/signal-engine/local-ai");
    expect(FORGE_BASE).toBe("http://127.0.0.1:11434");
    expect(hasModel({ models: [{ name: "qwen3:4b" }, { name: LOCAL_MODEL }] })).toBe(true);
    expect(hasModel({ models: [{ name: `${LOCAL_MODEL}:latest` }] })).toBe(true);
    expect(hasModel({ models: [{ name: "qwen3:4b" }] })).toBe(false);
    expect(hasModel(null)).toBe(false);
  });
});
