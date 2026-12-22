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
  it("gives the graphics card every analyst, then the PC's own model one", async () => {
    const { GPU_SEATS, setGpuAi, setLocalAi, leaseLocalAi } = await import("./local-ai");
    setLocalAi({ url: "pc", model: "small", timeoutMs: 1 });
    setGpuAi({ url: "gpu", model: "big", timeoutMs: 1 });
    const all = Array.from({ length: GPU_SEATS }, () => leaseLocalAi());
    expect(all.every((a) => a?.ai.name === "gpu")).toBe(true);
    const b = leaseLocalAi();
    expect(b?.ai.url).toBe("pc");
    expect(leaseLocalAi()).toBeNull();
    all[0]?.release();
    all[0]?.release(); // twice frees one seat only
    all[0] = leaseLocalAi();
    expect(all[0]?.ai.name).toBe("gpu");
    expect(leaseLocalAi()).toBeNull();
    for (const x of [...all, b]) x?.release();
    // The Boss is rendering: the card gets nothing, the PC's own model and the online keys carry on.
    let free = false;
    setGpuAi({ url: "gpu", model: "big", timeoutMs: 1, free: () => free });
    const c = leaseLocalAi();
    expect(c?.ai.url).toBe("pc");
    c?.release();
    free = true;
    const d = leaseLocalAi();
    expect(d?.ai.name).toBe("gpu");
    d?.release();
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

describe("the graphics card is only used while it's free (the Boss, 2026-12-22)", () => {
  const now = 1_800_000_000_000;
  const file = (at: number, cards: unknown) => JSON.stringify({ at, cards });
  it("reads the Forge's cards: this PC or the home network only, and only while fresh", async () => {
    const { parseForgeCards } = await import("./local-ai");
    const cards = [
      { ip: "127.0.0.1", free: true, why: "" },
      { ip: "192.168.50.34", free: false, why: "rendering" },
      { ip: "8.8.8.8", free: true },
      { ip: "evil.com", free: true },
    ];
    expect(parseForgeCards(file(now / 1000, cards), now)).toEqual([
      { ip: "127.0.0.1", free: true, why: "" },
      { ip: "192.168.50.34", free: false, why: "rendering" },
    ]);
    expect(parseForgeCards(file(now / 1000 - 200, cards), now)).toEqual([]);
    for (const bad of [null, "", "{", "[]", file(now / 1000, "x")]) expect(parseForgeCards(bad, now)).toEqual([]);
  });

  const until = async (ok: () => boolean) => {
    for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
    expect(ok()).toBe(true);
  };
  it("finds the card on its own PC, stops while it's busy (no tests either) and comes back", async () => {
    const { startGpuSeat } = await import("../../tools/signal-engine/gpu-seat");
    const { GPU_MODEL, gpuAi, leaseLocalAi } = await import("./local-ai");
    let asked = 0;
    const real = globalThis.fetch;
    globalThis.fetch = (async (u: string) => {
      if (!String(u).startsWith("http://127.0.0.1:11434/")) throw new Error("off");
      if (String(u).endsWith("/api/tags")) return Response.json({ models: [{ name: GPU_MODEL }] });
      asked++;
      return Response.json({ choices: [] });
    }) as typeof fetch;
    let card = { ip: "127.0.0.1", free: true, why: "" };
    const seat = startGpuSeat({ log: () => {}, lanIp: () => undefined, cards: () => [card], peers: async () => [], every: 10 });
    try {
      await until(() => seat.state().ok);
      expect(seat.state().host).toBe("127.0.0.1");
      const tests = asked;
      await new Promise((r) => setTimeout(r, 80));
      expect(asked).toBe(tests); // not tested again every round
      card = { ip: "127.0.0.1", free: false, why: "rendering" };
      expect(leaseLocalAi()).toBeNull(); // at once, before the next check
      await until(() => !seat.state().ok);
      expect(seat.state().note).toContain("rendering");
      expect(gpuAi()).toBeNull();
      await new Promise((r) => setTimeout(r, 60));
      expect(asked).toBe(tests);
      card = { ip: "127.0.0.1", free: true, why: "" };
      await until(() => seat.state().ok);
    } finally {
      seat.stop();
      globalThis.fetch = real;
    }
  });
  it("puts the chart first for the card, so the second analyst is quicker", async () => {
    const { localMessages } = await import("./signal-desk.server");
    expect(localMessages("job", "chart", true).map((m) => m.content)).toEqual(["chart", "job"]);
    expect(localMessages("job", "chart", false).map((m) => m.content)).toEqual(["job", "chart"]);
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
