export const REPO: string;
export const TAG: string;
export const CHECK_EVERY_MS: number;
export const KEEP: number;
export function parseEnv(text: string | null | undefined): Record<string, string>;
export function cleanVersion(v: unknown): string | null;
export function toPrune(folders: string[], inUse: string[], keep?: number, mtime?: (v: string) => number): string[];
export function crashedOut(crashTimes: number[], now: number, previous: string | null | undefined): boolean;
export const KEY_NAME: string;
export function siteEnv(all: Record<string, string>): Record<string, string>;
export function releaseFile(
  name: string,
  opts?: { key?: string; base?: string; get?: (url: string, init?: RequestInit) => Promise<Response>; timeoutMs?: number },
): Promise<Response>;
