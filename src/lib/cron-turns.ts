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

/**
 * The backup to the hub runs once a night, not live (the Boss, 2026-12-06: "don't waste Cloudflare and Lovable at
 * the same time", chose the Cloudflare nightly copy only). Every minute of this UTC hour it sends what changed
 * since the night before, until it has caught up; the hub's nightly R2 copy to Cloudflare follows at 03:17 UTC.
 */
export const BACKUP_HOUR_UTC = 2;

/** Whether the nightly backup to the hub runs in this minute (any minute of BACKUP_HOUR_UTC). Pure. */
export function backupDue(now: number): boolean {
  return new Date(now).getUTCHours() === BACKUP_HOUR_UTC;
}

/** The backup's full sweep copies one page this often (only inside the nightly hour). */
export const SWEEP_EVERY_MS = 50_000; // one page each run of the nightly hour (60 pages a night)

/** Whether the backup's full sweep may copy a page now. Pure. */
export function sweepDue(sweptAt: string | undefined, now: number): boolean {
  const t = sweptAt ? Date.parse(sweptAt) : NaN;
  return !Number.isFinite(t) || now - t >= SWEEP_EVERY_MS;
}
