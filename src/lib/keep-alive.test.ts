import { expect, test, vi } from "vitest";
import { keepAlive } from "./keep-alive.server";

test("hands the work to the server and answers straight away", async () => {
  const waitUntil = vi.fn();
  let done = () => {};
  const work = new Promise<void>((ok) => (done = ok));
  await keepAlive(work, { waitUntil });
  expect(waitUntil).toHaveBeenCalledTimes(1);
  done();
});

test("a server that can't stay awake waits for the work, but not for ever", async () => {
  vi.useFakeTimers();
  let saved = false;
  await keepAlive(
    Promise.resolve().then(() => void (saved = true)),
    {},
  );
  expect(saved).toBe(true);
  const slow = keepAlive(new Promise(() => {}), {});
  await vi.advanceTimersByTimeAsync(2500);
  await slow;
  vi.useRealTimers();
});

test("work that fails never breaks the answer", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await expect(keepAlive(Promise.reject(new Error("no")), {})).resolves.toBeUndefined();
  warn.mockRestore();
});
