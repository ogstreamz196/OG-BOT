// O.G CA$H for other OGSTREAMZ apps (the Boss, 2026-12-07: one currency for every app, a payment method only,
// no cash-out). Pure helpers; the server side is og-cash.server.ts, the API /api/public/ogcash.

/** Where the apps allowed to take O.G CA$H live (site_content): { [appId]: AppEntry }. */
export const CASH_APPS_KEY = "cash.apps";
/** Each app's spend today (site_content cash.day.<appId>): { v, day, spent, orders }. */
export const CASH_DAY_PREFIX = "cash.day.";
/** 5 O.G CA$H = £0.99 (CUSTOM_COIN_UNIT). */
export const CASH_PER_UNIT = 5;
export const UNIT_PENCE = 99;
export const DEFAULT_DAILY_CAP = 2000;

export type AppEntry = {
  name: string;
  hash: string;
  dailyCap: number;
  createdAt: string;
  /** Where the pay page sends the member back to (https only). */
  returnUrl?: string;
};

/** Return pages for apps OG B0T already knows, used when the Boss hasn't set one. */
export const KNOWN_RETURN: Record<string, string> = {
  squishi: "https://squishy.city/grownups",
};

/** An https return address, or null. Pure. */
export function cleanReturnUrl(v: unknown): string | null {
  try {
    const u = new URL(String(v ?? ""));
    return u.protocol === "https:" && !u.hash && String(v).length <= 200 ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The page an app's buyers go back to. Pure. */
export const returnUrlOf = (id: string, app: Pick<AppEntry, "returnUrl">) =>
  cleanReturnUrl(app.returnUrl) ?? KNOWN_RETURN[id] ?? null;

/** A device challenge: the base64url SHA-256 of a secret the app keeps. Pure. */
export const isChallenge = (c: unknown): c is string =>
  typeof c === "string" && /^[A-Za-z0-9_-]{43}$/.test(c);

/** What an app asks the member to pay for on the pay page. Pure. */
export function cleanPayRequest(raw: Record<string, unknown>) {
  const app = cleanAppId(raw.app);
  const amount = Math.floor(Number(raw.amount));
  const item = String(raw.item ?? "");
  const label = String(raw.label ?? "")
    .replace(/[^\p{L}\p{N} .,'&()+-]/gu, "")
    .trim()
    .slice(0, 60);
  if (!app || !isChallenge(raw.c) || !(amount >= 1 && amount <= 500)) return null;
  if (!/^[a-z0-9-]{1,30}$/.test(item) || !label) return null;
  return { app, amount, item, label, challenge: raw.c as string };
}

/** O.G CA$H for a price in pence: 5 per £0.99, rounded up. Pure. */
export function cashForPence(pence: number): number {
  if (!Number.isFinite(pence) || pence <= 0) return 0;
  return Math.ceil(pence / UNIT_PENCE) * CASH_PER_UNIT;
}

/** An app id: lower-case letters, digits and dashes. Pure. */
export function cleanAppId(v: unknown): string | null {
  const s = String(v ?? "")
    .trim()
    .toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,39}$/.test(s) ? s : null;
}

/** An order id from the app: up to 80 safe characters. Pure. */
export function cleanOrderId(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return /^[A-Za-z0-9._:-]{1,80}$/.test(s) ? s : null;
}

export function parseApps(raw: unknown): Record<string, AppEntry> {
  try {
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!v || typeof v !== "object") return {};
    const out: Record<string, AppEntry> = {};
    for (const [id, e] of Object.entries(v as Record<string, Partial<AppEntry>>)) {
      if (!cleanAppId(id) || typeof e?.hash !== "string") continue;
      out[id] = {
        name: String(e.name ?? id).slice(0, 60),
        hash: e.hash,
        dailyCap: Number(e.dailyCap) > 0 ? Math.floor(Number(e.dailyCap)) : DEFAULT_DAILY_CAP,
        createdAt: String(e.createdAt ?? ""),
        ...(cleanReturnUrl(e.returnUrl) ? { returnUrl: cleanReturnUrl(e.returnUrl)! } : {}),
      };
    }
    return out;
  } catch {
    return {};
  }
}

/** Today's spend for an app, and whether `amount` more stays under its cap. Pure. */
export function capRoom(
  day: { day?: string; spent?: number } | null,
  today: string,
  amount: number,
  cap: number,
): { ok: boolean; spent: number } {
  const spent = day?.day === today ? Number(day.spent) || 0 : 0;
  return { ok: spent + amount <= cap, spent };
}

/** A UUID made from text (the ledger's spend is idempotent on a UUID reference). Pure, given the hash. */
export function uuidFromHex(hex: string): string {
  const h = hex.padEnd(32, "0").slice(0, 32).split("");
  h[12] = "5";
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
