import { z } from "zod";

/** The bots' settings backup: its shape, what restoring it would change, and the lock on the tokens. */
export const BACKUP_KIND = "og-bots-backup";
export const PASSPHRASE_MIN = 12;
const ROUNDS = 600_000;

const sealed = z.object({
  method: z.literal("AES-256-GCM/PBKDF2-SHA256"),
  rounds: z.number().int().min(100_000).max(2_000_000),
  salt: z.string().max(200),
  iv: z.string().max(200),
  data: z.string().max(500_000),
});
export type Sealed = z.infer<typeof sealed>;

export const backupSchema = z.object({
  kind: z.literal(BACKUP_KIND),
  version: z.literal(1),
  savedAt: z.string().max(60),
  bots: z
    .array(
      z.object({
        id: z.string().uuid(),
        botId: z.number().int().positive(),
        username: z.string().max(64),
        name: z.string().min(2).max(60),
        role: z.enum(["trade", "assistant", "copy"]),
        instructions: z.string().max(2000),
        enabled: z.boolean(),
      }),
    )
    .max(200),
  groups: z
    .array(
      z.object({
        chatId: z.string().regex(/^-\d{5,16}$/),
        title: z.string().max(300).nullable(),
        workers: z.array(z.string().regex(/^(trade|[a-f0-9-]{36})$/)).max(200),
      }),
    )
    .max(500),
  /** To read only: restoring never touches trading. */
  copySettings: z.unknown().optional(),
  tokens: sealed.nullable(),
});
export type BotBackup = z.infer<typeof backupSchema>;

const SECRET = /token|secret|key|pass|login|account|pin/i;
/** Leaves out anything that could be a secret, at any depth. Pure. */
export function withoutSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !SECRET.test(k))
        .map(([k, v]) => [k, withoutSecrets(v)]),
    );
  if (typeof value === "string" && /\d{6,}:[A-Za-z0-9_-]{20,}/.test(value)) return "[left out]";
  return value;
}

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
async function lock(passphrase: string, salt: Uint8Array, rounds: number) {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase.normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations: rounds },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Tokens by Telegram bot number, locked with the passphrase. */
export async function sealTokens(
  tokens: Record<string, string>,
  passphrase: string,
): Promise<Sealed> {
  if (passphrase.length < PASSPHRASE_MIN)
    throw new Error(`Use a passphrase of at least ${PASSPHRASE_MIN} characters`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await lock(passphrase, salt, ROUNDS),
    new TextEncoder().encode(JSON.stringify(tokens)),
  );
  return {
    method: "AES-256-GCM/PBKDF2-SHA256",
    rounds: ROUNDS,
    salt: b64(salt),
    iv: b64(iv),
    data: b64(new Uint8Array(data)),
  };
}

export async function openTokens(s: Sealed, passphrase: string): Promise<Record<string, string>> {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(s.iv, "base64") },
      await lock(passphrase, Buffer.from(s.salt, "base64"), s.rounds),
      Buffer.from(s.data, "base64"),
    );
    return z.record(z.string(), z.string()).parse(JSON.parse(new TextDecoder().decode(plain)));
  } catch {
    throw new Error("That passphrase doesn't open this backup");
  }
}

export type LiveBot = BotBackup["bots"][number];
export type RestoreStep = {
  botId: number;
  name: string;
  action: "same" | "change" | "add" | "needs_token";
  changes: string[];
};

/** What restoring would do. Bots are matched by Telegram's own number. Nothing is ever removed. Pure. */
export function planRestore(backup: BotBackup, live: LiveBot[], hasTokens: boolean): RestoreStep[] {
  return backup.bots.map((b) => {
    const now = live.find((l) => l.botId === b.botId);
    if (!now)
      return {
        botId: b.botId,
        name: b.name,
        action: hasTokens ? "add" : "needs_token",
        changes: [],
      };
    const changes = [
      ...(now.name !== b.name ? [`name: ${now.name} → ${b.name}`] : []),
      ...(now.role !== b.role ? [`job: ${now.role} → ${b.role}`] : []),
      ...(now.instructions !== b.instructions ? ["instructions"] : []),
      ...(now.enabled !== b.enabled ? [b.enabled ? "switched on" : "switched off"] : []),
    ];
    return { botId: b.botId, name: b.name, action: changes.length ? "change" : "same", changes };
  });
}
