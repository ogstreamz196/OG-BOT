// The minute watcher's jobs after the tracking passes used to run one after another and pushed the
// run past the 50-second limit pg_net waits (about 40 timeouts an hour on 2026-12-01). They are
// independent, so they now start together and each gets until a shared deadline: one that isn't done
// by then reports "late" and simply runs again next minute (every one of them is best effort and
// picks up where it left off). Pure helper, easy to test.

/** The answer for a job that didn't finish by the deadline. */
export const LATE = "late" as const;

/**
 * Runs a job against a deadline (epoch ms): its result, `fallback` if it throws, or LATE if it's
 * still running at the deadline. Never throws.
 */
export function byDeadline<T>(
  job: () => Promise<T>,
  deadline: number,
  fallback: T,
  now: () => number = Date.now,
): Promise<T | typeof LATE> {
  const left = Math.max(0, deadline - now());
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<typeof LATE>((resolve) => {
    timer = setTimeout(() => resolve(LATE), left);
  });
  let run: Promise<T>;
  try {
    run = job().catch(() => fallback);
  } catch {
    run = Promise.resolve(fallback);
  }
  return Promise.race([run, late]).finally(() => clearTimeout(timer));
}
