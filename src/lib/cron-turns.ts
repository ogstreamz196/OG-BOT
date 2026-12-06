// When the minute jobs' heavy parts run (2026-12-06). The trade watcher and the scan run on the host's
// per-request CPU and memory limit; doing every heavy job in the same run got about 1 run in 16 killed (a 502)
// and the scan out of CPU (Cloudflare 1102). Pure and browser-safe.

/** The heavy studies in the trade watcher, one per minute in turn. */
export const HEAVY_TURNS = ["learning", "filters", "autopsy", "microlab"] as const;
export type HeavyTurn = (typeof HEAVY_TURNS)[number];

const minuteOf = (now: number) => Math.floor(now / 60_000);

/** Which heavy study may run in this minute. Pure. */
export function heavyTurn(now: number): HeavyTurn {
  return HEAVY_TURNS[minuteOf(now) % HEAVY_TURNS.length];
}

/** The live backup to the hub runs every BACKUP_EVERY_MIN minutes. */
export const BACKUP_EVERY_MIN = 5;

/** Whether the live backup runs in this minute (2 past every 5, away from the studies' busy minute 0). Pure. */
export function backupDue(now: number): boolean {
  return minuteOf(now) % BACKUP_EVERY_MIN === 2;
}

/** The backup's full sweep copies one page this often (was every run). */
export const SWEEP_EVERY_MS = 30 * 60_000;

/** Whether the backup's full sweep may copy a page now. Pure. */
export function sweepDue(sweptAt: string | undefined, now: number): boolean {
  const t = sweptAt ? Date.parse(sweptAt) : NaN;
  return !Number.isFinite(t) || now - t >= SWEEP_EVERY_MS;
}

