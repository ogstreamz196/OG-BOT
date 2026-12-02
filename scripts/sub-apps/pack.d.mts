/** Writes every sub app's Android and iOS zips into outDir/<id>/repos/; returns what was written. */
export function packAll(outDir: string): string[];
export function packSubApp(id: string): Record<string, Buffer>;
export function zip(files: { name: string; data: Buffer; mode?: number }[]): Buffer;
