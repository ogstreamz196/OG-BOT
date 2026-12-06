// The server side of connecting an OG SIGNAL BOT from the dashboard (copier-link.ts has the flow). Pending
// links live in site_content under copier.link.<sha256(code)> (server only: site_content isn't readable by
// members), holding only hashes; the token is made when the bot collects it and is never stored here.
import { createHash, randomBytes } from "crypto";
import {
  CONNECT_PREFIX,
  CONNECT_TTL_MS,
  LINK_POLL_SECONDS,
  LINK_PREFIX,
  LINK_TTL_MS,
  MYCODE_PREFIX,
  SIGNALS_APP,
  SIGNALS_APP_FALLBACK,
  cleanLabel,
  codeFromBytes,
  linkExpired,
  linkPageUrl,
  myCodeUsable,
  normaliseCode,
  parseConnectRow,
  parseLinkRow,
  parseMyCodeRow,
  type LinkRow,
} from "./copier-link";

type Admin = any;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rowKey = (code: string) => `${LINK_PREFIX}${sha(code)}`;
const connectKey = (code: string) => `${CONNECT_PREFIX}${sha(code)}`;
const myCodeKey = (userId: string) => `${MYCODE_PREFIX}${userId}`;

/* ── which address the OG Signals app answers on ───────────────────────── */

let appBase: { url: string; at: number } | null = null;
/** signals.ogbot.co.uk once it answers, else the main site in OG Signals mode (checked every 10 minutes). */
export async function signalsAppBase(): Promise<string> {
  if (appBase && Date.now() - appBase.at < 10 * 60_000) return appBase.url;
  let url = SIGNALS_APP_FALLBACK;
  try {
    const r = await fetch(`${SIGNALS_APP}/welcome`, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(3000),
    });
    if (r.status >= 200 && r.status < 400) url = SIGNALS_APP;
    await r.body?.cancel();
  } catch {
    /* not set up yet */
  }
  appBase = { url, at: Date.now() };
  return url;
}

/* ── a small limit on new codes per address ────────────────────────────── */

const starts = new Map<string, { n: number; until: number }>();
function tooMany(ip: string): boolean {
  const now = Date.now();
  const t = starts.get(ip);
  if (!t || t.until < now) {
    starts.set(ip, { n: 1, until: now + 10 * 60_000 });
    if (starts.size > 5000) starts.delete(starts.keys().next().value!);
    return false;
  }
  t.n += 1;
  return t.n > 20;
}

async function readRow(admin: Admin, code: string): Promise<{ raw: string; row: LinkRow } | null> {
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", rowKey(code))
    .maybeSingle();
  const raw = (data as { value?: string } | null)?.value;
  const row = parseLinkRow(raw);
  return raw && row ? { raw, row } : null;
}

/** Writes the row only if it's still exactly what was read (so two callers can't both win). */
async function swapRow(admin: Admin, code: string, was: string, next: LinkRow): Promise<boolean> {
  const { data, error } = await admin
    .from("site_content")
    .update({ value: JSON.stringify(next), updated_at: new Date().toISOString() })
    .eq("key", rowKey(code))
    .eq("value", was)
    .select("key");
  return !error && Array.isArray(data) && data.length === 1;
}

/** Old links are cleared now and then (best effort). */
async function sweep(admin: Admin) {
  if (Math.random() > 0.1) return;
  const { data } = await admin
    .from("site_content")
    .select("key, value")
    .like("key", `${LINK_PREFIX}%`)
    .limit(200);
  const old = ((data ?? []) as { key: string; value: string }[])
    .filter((r) => {
      const row = parseLinkRow(r.value);
      return !row || Date.parse(row.expiresAt) < Date.now() - 60 * 60_000;
    })
    .map((r) => r.key);
  if (old.length) await admin.from("site_content").delete().in("key", old);
}

export type StartResult =
  | {
      ok: true;
      code: string;
      secret: string;
      url: string;
      expiresAt: string;
      pollSeconds: number;
    }
  | { ok: false; reason: "too_many" | "failed" };

/** Step 1: a bot without a token asks for a code. */
export async function startLink(
  admin: Admin,
  hello: { stick?: unknown; host?: unknown; account?: unknown },
  ip: string,
): Promise<StartResult> {
  if (tooMany(ip)) return { ok: false, reason: "too_many" };
  await sweep(admin).catch(() => undefined);
  const code = codeFromBytes(randomBytes(16));
  const secret = randomBytes(24).toString("base64url");
  const now = Date.now();
  const row: LinkRow = {
    secretHash: sha(secret),
    stick: cleanLabel(hello.stick, 80) ?? "",
    host: cleanLabel(hello.host),
    account: cleanLabel(hello.account, 20),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + LINK_TTL_MS).toISOString(),
  };
  const { error } = await admin
    .from("site_content")
    .insert({ key: rowKey(code), value: JSON.stringify(row), updated_at: row.createdAt });
  if (error) return { ok: false, reason: "failed" };
  return {
    ok: true,
    code,
    secret,
    url: linkPageUrl(await signalsAppBase(), code),
    expiresAt: row.expiresAt,
    pollSeconds: LINK_POLL_SECONDS,
  };
}

export type LinkView =
  | {
      ok: true;
      code: string;
      host: string | null;
      account: string | null;
      expiresAt: string;
      state: "waiting" | "approved" | "connected";
      /** Approved by someone else's account (shown as "already connected"). */
      mine: boolean;
    }
  | { ok: false; reason: "invalid" | "expired" };

/** What the dashboard shows for a code (the member checks it's their own PC before connecting). */
export async function viewLink(admin: Admin, userId: string, input: unknown): Promise<LinkView> {
  const code = normaliseCode(input);
  if (!code) return { ok: false, reason: "invalid" };
  const got = await readRow(admin, code);
  if (!got) return { ok: false, reason: "invalid" };
  const { row } = got;
  if (linkExpired(row) && !row.deliveredAt) return { ok: false, reason: "expired" };
  return {
    ok: true,
    code,
    host: row.host,
    account: row.account,
    expiresAt: row.expiresAt,
    state: row.deliveredAt ? "connected" : row.approvedBy ? "approved" : "waiting",
    mine: !row.approvedBy || row.approvedBy === userId,
  };
}

export type ApproveResult = { ok: true } | { ok: false; message: string };

/** Step 2: the signed-in member presses Connect. They need OG SIGNAL BOT access (the Boss always has it). */
export async function approveLink(
  admin: Admin,
  userId: string,
  input: unknown,
  boss: boolean,
): Promise<ApproveResult> {
  const code = normaliseCode(input);
  if (!code) return { ok: false, message: "That code isn't right. Check it on the bot's window." };
  const got = await readRow(admin, code);
  if (!got) return { ok: false, message: "That code isn't right. Check it on the bot's window." };
  const { raw, row } = got;
  if (linkExpired(row))
    return { ok: false, message: "That code has run out. The bot shows a new one by itself." };
  if (row.approvedBy && row.approvedBy !== userId)
    return { ok: false, message: "That code is already connected to another account." };
  if (row.approvedBy === userId) return { ok: true };
  if (!boss) {
    const { myCopierFor } = await import("./copier-keys.server");
    const mine = await myCopierFor(admin, userId).catch(() => null);
    if (!mine || mine.state !== "active")
      return {
        ok: false,
        message:
          mine?.state === "expired"
            ? "Your OG SIGNAL BOT access has run out. Renew it below, then press Connect again."
            : mine?.state === "off"
              ? "Your OG SIGNAL BOT access is switched off. Message the Boss."
              : "You need OG SIGNAL BOT access first. Get it below, then press Connect again.",
      };
  }
  const ok = await swapRow(admin, code, raw, {
    ...row,
    approvedBy: userId,
    approvedAt: new Date().toISOString(),
  });
  return ok ? { ok: true } : { ok: false, message: "Couldn't connect just now. Try again." };
}

export type PollResult =
  | { status: "waiting"; pollSeconds: number }
  | { status: "expired" }
  | { status: "linked"; token: string }
  | { status: "refused"; message: string };

/** Step 3: the bot asks with its secret; once approved it gets its token, once. */
export async function pollLink(admin: Admin, input: unknown, secret: unknown): Promise<PollResult> {
  const code = normaliseCode(input);
  if (!code || typeof secret !== "string" || secret.length < 20) return { status: "expired" };
  const got = await readRow(admin, code);
  if (!got || got.row.secretHash !== sha(secret)) return { status: "expired" };
  const { raw, row } = got;
  if (row.deliveredAt) return { status: "expired" };
  if (!row.approvedBy)
    return linkExpired(row)
      ? { status: "expired" }
      : { status: "waiting", pollSeconds: LINK_POLL_SECONDS };
  // Claim it first, so only one answer ever carries a token.
  if (!(await swapRow(admin, code, raw, { ...row, deliveredAt: new Date().toISOString() })))
    return { status: "waiting", pollSeconds: LINK_POLL_SECONDS };
  const userId = row.approvedBy;
  // The Boss: his own master token (no expiry, no device limit; the Boss, 2026-12-04).
  const { data: bossRole } = await admin.rpc("has_role", { _user_id: userId, _role: "boss" });
  if (bossRole === true) {
    const { COPY_TOKEN_KEY } = await import("./mt5-account.server");
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", COPY_TOKEN_KEY)
      .maybeSingle();
    const feed = String((data as { value?: string } | null)?.value ?? "");
    if (feed.length >= 24) return { status: "linked", token: feed };
  }
  // Members: a fresh token for their key (the expiry and the one-PC, one-account lock carry over; an older
  // token stops working).
  const { issueMyToken } = await import("./copier-keys.server");
  const made = await issueMyToken(admin, userId).catch(() => null);
  if (made) return { status: "linked", token: made.token };
  return {
    status: "refused",
    message: "This account has no OG SIGNAL BOT access right now. Get it on the OG Signals app.",
  };
}

/* ── connect code: the member's own code, typed into the bot (the Boss, 2026-12-06) ───────────────────── */

/** The member's current connect code, making a fresh one when there's none, it's run out, or it's been used. */
export async function myConnectCode(
  admin: Admin,
  userId: string,
): Promise<{ code: string; expiresAt: string }> {
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", myCodeKey(userId))
    .maybeSingle();
  const mine = parseMyCodeRow((data as { value?: string } | null)?.value);
  if (myCodeUsable(mine)) return { code: mine!.code, expiresAt: mine!.expiresAt };
  return newConnectCode(admin, userId);
}

/** Makes a fresh connect code for the member (replacing any old one). */
export async function newConnectCode(
  admin: Admin,
  userId: string,
): Promise<{ code: string; expiresAt: string }> {
  const now = Date.now();
  const code = codeFromBytes(randomBytes(16));
  const expiresAt = new Date(now + CONNECT_TTL_MS).toISOString();
  const createdAt = new Date(now).toISOString();
  await admin.from("site_content").upsert(
    [
      {
        key: connectKey(code),
        value: JSON.stringify({ userId, createdAt, expiresAt }),
        updated_at: createdAt,
      },
      {
        key: myCodeKey(userId),
        value: JSON.stringify({ code, createdAt, expiresAt }),
        updated_at: createdAt,
      },
    ],
    { onConflict: "key" },
  );
  return { code, expiresAt };
}

export type RedeemResult =
  | { ok: true; token: string }
  | { ok: false; reason: "invalid" | "used" | "no_access" | "failed"; message: string };

/** The bot sends the code the member typed; it gets that member's token, bound to this PC and MT5 account. */
export async function redeemConnectCode(
  admin: Admin,
  input: unknown,
  hello: { stick?: unknown; host?: unknown; account?: unknown },
): Promise<RedeemResult> {
  const code = normaliseCode(input);
  const bad = {
    ok: false as const,
    reason: "invalid" as const,
    message:
      "That code isn't right. Check it on the OG Signals app (the header, Store card or menu).",
  };
  if (!code) return bad;
  const { data } = await admin
    .from("site_content")
    .select("value")
    .eq("key", connectKey(code))
    .maybeSingle();
  const raw = (data as { value?: string } | null)?.value;
  const row = parseConnectRow(raw);
  if (!raw || !row) return bad;
  if (Date.parse(row.expiresAt) < Date.now())
    return {
      ok: false,
      reason: "invalid",
      message: "That code has run out. Open the OG Signals app for a fresh one.",
    };
  if (row.redeemedAt)
    return {
      ok: false,
      reason: "used",
      message:
        "That code was already used. Open the OG Signals app and tap the code for a fresh one.",
    };
  // Claim it first (single use), so two bots can't both take the same code.
  const { data: claimed, error } = await admin
    .from("site_content")
    .update({
      value: JSON.stringify({ ...row, redeemedAt: new Date().toISOString() }),
      updated_at: new Date().toISOString(),
    })
    .eq("key", connectKey(code))
    .eq("value", raw)
    .select("key");
  if (error || !Array.isArray(claimed) || claimed.length !== 1)
    return {
      ok: false,
      reason: "failed",
      message: "Couldn't connect just now. Try again in a minute.",
    };
  // Remember the labels the bot sent, so the dashboard can show which PC connected (best effort).
  void cleanLabel(hello.host); // host/account are bound on the key's first check-in, as the link flow does.
  // The Boss: his own master token (no expiry, no device limit; the Boss, 2026-12-04).
  const { data: bossRole } = await admin.rpc("has_role", { _user_id: row.userId, _role: "boss" });
  if (bossRole === true) {
    const { COPY_TOKEN_KEY } = await import("./mt5-account.server");
    const { data: feedRow } = await admin
      .from("site_content")
      .select("value")
      .eq("key", COPY_TOKEN_KEY)
      .maybeSingle();
    const feed = String((feedRow as { value?: string } | null)?.value ?? "");
    if (feed.length >= 24) return { ok: true, token: feed };
  }
  const { issueMyToken } = await import("./copier-keys.server");
  const made = await issueMyToken(admin, row.userId).catch(() => null);
  if (made) return { ok: true, token: made.token };
  return {
    ok: false,
    reason: "no_access",
    message:
      "This account has no OG SIGNAL BOT access right now. Get it on the OG Signals app, then try the code again.",
  };
}
