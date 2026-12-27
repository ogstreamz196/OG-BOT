// Work that carries on after the answer (saving a memory, an alert). The server stops the moment it has answered,
// so plain `void work()` gets cut off half way: hand it here instead. Never throws, never holds the answer long.
const LONGEST_WAIT_MS = 2500;

type Waits = { waitUntil?: (p: Promise<unknown>) => unknown };

export async function keepAlive(work: Promise<unknown>, request?: unknown): Promise<void> {
  const quiet = work.catch((e) => console.warn("after the answer:", (e as Error)?.message ?? e));
  try {
    const req = (request ??
      (await import("@tanstack/react-start/server")).getRequest()) as Waits | null;
    if (typeof req?.waitUntil === "function") {
      req.waitUntil(quiet);
      return;
    }
  } catch {
    /* not in a request: wait a little below */
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    quiet,
    new Promise((done) => {
      timer = setTimeout(done, LONGEST_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}
