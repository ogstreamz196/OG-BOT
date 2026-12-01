import { describe, expect, it } from "vitest";
import { byDeadline, LATE } from "./run-by-deadline";

const wait = <T>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

describe("the watcher's jobs run against one deadline", () => {
  it("a quick job gives its answer", async () => {
    expect(await byDeadline(() => wait(5, "done"), Date.now() + 200, "x")).toBe("done");
  });
  it("a slow job says late at the deadline instead of holding the run up", async () => {
    const t0 = Date.now();
    expect(await byDeadline(() => wait(500, "done"), Date.now() + 30, "x")).toBe(LATE);
    expect(Date.now() - t0).toBeLessThan(300);
  });
  it("a job that throws (or fails to start) gives its fallback", async () => {
    expect(
      await byDeadline(() => Promise.reject(new Error("no")), Date.now() + 200, "fallback"),
    ).toBe("fallback");
    expect(
      await byDeadline(
        () => {
          throw new Error("no");
        },
        Date.now() + 200,
        0,
      ),
    ).toBe(0);
  });
  it("side by side: many jobs take as long as the slowest, not the sum", async () => {
    const t0 = Date.now();
    const deadline = Date.now() + 1000;
    const out = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => byDeadline(() => wait(60, n), deadline, 0)),
    );
    expect(out).toEqual([1, 2, 3, 4, 5]);
    expect(Date.now() - t0).toBeLessThan(250);
  });
});
