// Where the OG SIGNAL ENGINE keeps things on the Boss's PC (the Boss, 2026-12-09: "asking me where I want to
// install everything an where to add the catagoried files. U separate all back ups"). The installer asks for two
// places: the program folder (default C:\OG-SIGNAL-ENGINE, holds the engine, its settings and the pairing key)
// and the data folder (default <program>\Data, any drive inside the PC). The data folder is split like this.

export const DATA_LAYOUT = {
  /** The live learning database (signals.db): the shadow trades the PC keeps (stage 2). */
  database: ["Database"],
  /** A live copy of the cloud's signal tables (cloud.db), for the desktop app; refreshed every 5 minutes. */
  cloudCopy: ["Cloud-Copy"],
  /** signals.db once a day (newest 14 kept). */
  daily: ["Backups", "Daily"],
  /** signals.db once a week (newest 12 kept). */
  weekly: ["Backups", "Weekly"],
  /** Every cloud table, every night, one gzip file per table (newest 14 nights kept). */
  cloudNightly: ["Backups", "Cloud-Nightly"],
  /** CSV files exported from OG B0T Control. */
  exports: ["Exports"],
  /** The engine's own log. */
  logs: ["Logs"],
  /** The PC's free AI (Ollama and its model), downloaded once. */
  localAi: ["Local-AI"],
} as const;

export type DataPlace = keyof typeof DATA_LAYOUT;
export type DataPaths = Record<DataPlace, string> & { root: string };

export const KEEP = { daily: 14, weekly: 12, cloudNightly: 14 } as const;

/** The data folder's places, joined with the given path joiner (node:path on the PC). Pure. */
export function dataPaths(root: string, join: (...p: string[]) => string): DataPaths {
  const out = { root } as DataPaths;
  for (const [k, parts] of Object.entries(DATA_LAYOUT)) out[k as DataPlace] = join(root, ...parts);
  return out;
}

/** The folders as Windows paths under the data folder, for the installer. Pure. */
export const WINDOWS_DATA_FOLDERS = Object.values(DATA_LAYOUT).map((p) => p.join("\\"));

/** The engine's settings file in the program folder, written by the installer. Pure. */
export function readSettings(text: string | null): { dataDir?: string } {
  try {
    const v = JSON.parse((text ?? "").replace(/^\uFEFF/, "")) as { dataDir?: unknown };
    return typeof v?.dataDir === "string" && v.dataDir.trim() ? { dataDir: v.dataDir.trim() } : {};
  } catch {
    return {};
  }
}

/** Backup files to remove so only the newest `keep` remain (names sort by date). Pure. */
export function oldCopies(names: string[], pattern: RegExp, keep: number): string[] {
  return names
    .filter((n) => pattern.test(n))
    .sort()
    .slice(0, Math.max(0, names.filter((n) => pattern.test(n)).length - keep));
}
