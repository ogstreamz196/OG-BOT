import { describe, expect, it } from "vitest";
import { parsePcCheck, pcCheckLine } from "./pc-check";

describe("parsePcCheck", () => {
  it("reads GPUs, MT5 and Python, preferring nvidia-smi memory", () => {
    const out = JSON.stringify({
      cpu: "Intel(R) Core(TM) i5-1235U ",
      gpus: [
        { name: "NVIDIA GeForce RTX 3060", ram: 4293918720 },
        { name: "Microsoft Basic Display Adapter", ram: 0 },
      ],
      nvidia: ["NVIDIA GeForce RTX 3060, 12288"],
      terminals: [
        "C:\\Program Files\\Vantage International MT5",
        "C:\\Program Files\\Vantage International MT5",
      ],
      running: "C:\\Program Files\\Vantage International MT5\\terminal64.exe",
      python: [
        "C:\\Users\\x\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe",
        "C:\\Python312\\python.exe",
      ],
    });
    const c = parsePcCheck(`noise\n${out}\n`, { cores: 12, ramBytes: 16 * 1024 ** 3, at: "t" });
    expect(c.gpus).toEqual([{ name: "NVIDIA GeForce RTX 3060", vramGb: 12 }]);
    expect(c.mt5).toEqual({
      installs: ["Vantage International MT5"],
      running: true,
      vantage: true,
    });
    expect(c.python).toBe("C:\\Python312\\python.exe");
    expect(c.localAi).toBe("good");
    expect(pcCheckLine(c)).toContain("MT5: Vantage installed, running");
  });
  it("is safe on rubbish", () => {
    const c = parsePcCheck("not json");
    expect(c.gpus).toEqual([]);
    expect(c.mt5.installs).toEqual([]);
    expect(c.localAi).toBe("none");
    expect(pcCheckLine(c)).toContain("MT5: not installed");
  });
  it("counts an Intel-only PC as no local AI", () => {
    const c = parsePcCheck(
      JSON.stringify({ gpus: { name: "Intel(R) UHD Graphics", ram: 1073741824 } }),
    );
    expect(c.gpus[0].vramGb).toBe(1);
    expect(c.localAi).toBe("none");
  });
});
