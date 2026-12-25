export const REPO: string;
export const TAG: string;
export const CHECK_EVERY_MS: number;
export const KEEP: number;
export function parseEnv(text: string | null | undefined): Record<string, string>;
export function pickBuild(release: unknown): { zip: string; info: string } | null;
export function cleanVersion(v: unknown): string | null;
export function toPrune(folders: string[], inUse: string[], keep?: number, mtime?: (v: string) => number): string[];
export function crashedOut(crashTimes: number[], now: number, previous: string | null | undefined): boolean;
