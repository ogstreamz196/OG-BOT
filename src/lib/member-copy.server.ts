// Members' own MT5 accounts copying the signals bot, through each member's own MetaApi key (the Boss,
// 2026-12-01). One site_content row per member, "member.copy.<user id>" (only the service role and the
// Boss can read site_content rows like it); the MetaApi key is sealed with TELEGRAM_CREDENTIAL_KEY and the
// MT5 password goes straight to MetaApi, never stored. Server only. Nothing here throws to the caller.
import {
  MEMBER_COPY_PREFIX,
  connectProblem,
  memberLot,
  parseMemberCopy,
  publicView,
  type MemberCopy,
  type MemberRisk,
} from "./member-copy";

type Admin = any;
const PROVISIONING = "https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai";
const BALANCE_FRESH_MS = 5 * 60_000;

function sealKey(): string | null {
  return process.env["TELEGRAM_CREDENTIAL_KEY"] || null;
}

export async function loadCopy(admin: Admin, userId: string): Promise<MemberCopy | null> {
  try {
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", MEMBER_COPY_PREFIX + userId)
      .maybeSingle();
    return parseMemberCopy((data as { value?: string } | null)?.value);
  } catch {
    return null;
  }
}

async function saveCopy(admin: Admin, userId: string, c: MemberCopy): Promise<boolean> {
  const { error } = await admin.from("site_content").upsert(
    {
      key: MEMBER_COPY_PREFIX + userId,
      value: JSON.stringify(c),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  return !error;
}

async function tokenOf(c: MemberCopy): Promise<string | null> {
  const key = sealKey();
  if (!key) return null;
  try {
    const { openToken } = await import("./telegram-fleet.server");
    return await openToken(c.tok, key);
  } catch {
    return null;
  }
}

/** One call to the member's own MetaApi account (client API in its region). */
async function memberApi<T = unknown>(
  c: MemberCopy,
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const token = await tokenOf(c);
  if (!token) return { ok: false, status: 0, data: null };
  try {
    const res = await fetch(
      `https://mt-client-api-v1.${c.region}.agiliumtrade.ai/users/current/accounts/${encodeURIComponent(c.acct)}${path}`,
      {
        method: init.method ?? "GET",
        headers: { "auth-token": token, "Content-Type": "application/json" },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(15_000),
      },
    );
    return {
      ok: res.ok,
      status: res.status,
      data: (await res.json().catch(() => null)) as T | null,
    };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/**
 * Connects a member's MT5 account with their own MetaApi key: creates the cloud account (the password
 * goes to MetaApi only), deploys it and saves the link with copying OFF and 25% risk.
 */
export async function connectMemberCopy(
  admin: Admin,
  userId: string,
  input: { token: string; login: string; password: string; server: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const problem = connectProblem(input);
  if (problem) return { ok: false, error: problem };
  const key = sealKey();
  if (!key) return { ok: false, error: "Copy trading can't be set up just now. Try again later." };
  const token = input.token.trim();
  const login = input.login.trim();
  const server = input.server.trim();
  try {
    const res = await fetch(`${PROVISIONING}/users/current/accounts`, {
      method: "POST",
      headers: { "auth-token": token, "Content-Type": "application/json" },
      body: JSON.stringify({
        login,
        password: input.password,
        name: `OG B0T copy ${login}`,
        server,
        platform: "mt5",
        magic: 0,
        type: "cloud-g2",
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (res.status === 401 || res.status === 403)
      return {
        ok: false,
        error:
          "MetaApi didn't accept that token. Copy the whole token again from MetaApi and paste it in.",
      };
    if (!res.ok || !data?.id)
      return {
        ok: false,
        error: `MetaApi couldn't connect that MT5 account (${res.status}). Check the account number, password and server name.`,
      };
    await fetch(`${PROVISIONING}/users/current/accounts/${encodeURIComponent(data.id)}/deploy`, {
      method: "POST",
      headers: { "auth-token": token },
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    const acct = (await fetch(
      `${PROVISIONING}/users/current/accounts/${encodeURIComponent(data.id)}`,
      {
        headers: { "auth-token": token },
        signal: AbortSignal.timeout(15_000),
      },
    )
      .then((r) => r.json())
      .catch(() => null)) as { region?: string } | null;
    const { sealToken } = await import("./telegram-fleet.server");
    const c: MemberCopy = {
      tok: await sealToken(token, key),
      acct: data.id,
      region: acct?.region && /^[a-z0-9-]{2,30}$/.test(acct.region) ? acct.region : "new-york",
      login,
      server,
      on: false,
      risk: 25,
      linkedAt: new Date().toISOString(),
      open: [],
    };
    if (!(await saveCopy(admin, userId, c)))
      return { ok: false, error: "Connected, but the site couldn't save it. Try again." };
    return { ok: true };
  } catch {
    return { ok: false, error: "MetaApi couldn't be reached just now. Try again in a minute." };
  }
}

/** The member's card: balance read fresh when it's older than five minutes. */
export async function memberCopyView(admin: Admin, userId: string, fresh = false) {
  const c = await loadCopy(admin, userId);
  if (!c) return publicView(null);
  const age = c.balanceAt ? Date.now() - Date.parse(c.balanceAt) : Infinity;
  if (fresh || age > BALANCE_FRESH_MS) {
    const r = await memberApi<{ balance?: number; currency?: string }>(c, "/account-information");
    if (r.ok && Number.isFinite(Number(r.data?.balance))) {
      c.balance = Number(r.data!.balance);
      c.currency = r.data?.currency ? String(r.data.currency) : "USD";
      c.balanceAt = new Date().toISOString();
      if (c.note && /balance|connect/i.test(c.note)) delete c.note;
    } else if (!c.balanceAt)
      c.note = "Your MT5 account is still connecting at MetaApi (it can take a few minutes).";
    await saveCopy(admin, userId, c);
  }
  return publicView(c);
}

export async function setMemberCopy(
  admin: Admin,
  userId: string,
  change: { on?: boolean; risk?: MemberRisk },
) {
  const c = await loadCopy(admin, userId);
  if (!c) return { ok: false as const, error: "Connect your MT5 account first." };
  if (change.on !== undefined) c.on = change.on;
  if (change.risk !== undefined) c.risk = change.risk;
  await saveCopy(admin, userId, c);
  return { ok: true as const, view: publicView(c) };
}

/** Disconnects: the cloud account is removed with the member's key and the link deleted. */
export async function disconnectMemberCopy(admin: Admin, userId: string): Promise<boolean> {
  const c = await loadCopy(admin, userId);
  if (!c) return true;
  const token = await tokenOf(c);
  if (token)
    await fetch(`${PROVISIONING}/users/current/accounts/${encodeURIComponent(c.acct)}`, {
      method: "DELETE",
      headers: { "auth-token": token },
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
  const { error } = await admin
    .from("site_content")
    .delete()
    .eq("key", MEMBER_COPY_PREFIX + userId);
  return !error;
}

async function allOn(admin: Admin): Promise<{ userId: string; c: MemberCopy }[]> {
  const { data } = await admin
    .from("site_content")
    .select("key, value")
    .like("key", `${MEMBER_COPY_PREFIX}%`)
    .limit(500);
  return ((data ?? []) as { key: string; value: string }[])
    .map((r) => ({ userId: r.key.slice(MEMBER_COPY_PREFIX.length), c: parseMemberCopy(r.value) }))
    .filter((x): x is { userId: string; c: MemberCopy } => !!x.c && x.c.on);
}

const DONE = new Set(["TRADE_RETCODE_DONE", "TRADE_RETCODE_PLACED", "TRADE_RETCODE_DONE_PARTIAL"]);

/**
 * A new signal went out: every member with copying on gets the same trade on their account, with the
 * signal's stop loss and take profit at their broker, on their band's lot. A market their broker doesn't
 * list, or whose minimum lot is bigger than theirs, is skipped. Returns how many accounts got it.
 */
export async function copyToMembers(
  admin: Admin,
  plan: import("./trade-signal-context.server").SignalPlan,
): Promise<number> {
  if ((plan.feeds as { bias?: boolean } | undefined)?.bias) return 0;
  let placed = 0;
  try {
    // The Boss's copy switch is the master (the Boss, 2026-12-08): off for him, nobody copies.
    const { data: cs } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const { copySettings } = await import("./copy-feed");
    if (copySettings((cs as { value?: string } | null)?.value).paused) return 0;
    const members = await allOn(admin);
    if (!members.length) return 0;
    const { tradeRequest, brokerSymbol } = await import("./mt5-autotrade.server");
    const { setupKey } = await import("./signal-results.server");
    const k = setupKey({
      id: "",
      market: plan.market,
      label: plan.label,
      direction: plan.direction,
      entry: plan.entry,
      stop: plan.stop,
      tp1: plan.targets[0],
      tp2: plan.targets[1],
      tp3: plan.targets[2],
      pip: plan.pip,
      decimals: plan.decimals,
    });
    const symbol = brokerSymbol(plan.market);
    await Promise.all(
      members.map(async ({ userId, c }) => {
        if (c.open?.some((o) => o.k === k)) return;
        if (!c.balanceAt || Date.now() - Date.parse(c.balanceAt) > BALANCE_FRESH_MS) {
          const r = await memberApi<{ balance?: number }>(c, "/account-information");
          if (r.ok && Number.isFinite(Number(r.data?.balance))) {
            c.balance = Number(r.data!.balance);
            c.balanceAt = new Date().toISOString();
          }
        }
        const lot = memberLot(c.balance, c.risk, plan.market);
        if (!lot) return;
        const spec = await memberApi<{ minVolume?: number }>(
          c,
          `/symbols/${encodeURIComponent(symbol)}/specification`,
        );
        if (!spec.ok || Number(spec.data?.minVolume ?? 0.01) > lot) return;
        const body = {
          ...tradeRequest(plan, symbol, `ogm${Date.now().toString(36)}`, Date.now(), lot),
          stopLoss: Number(plan.stop.toFixed(plan.decimals)),
        };
        const res = await memberApi<{
          stringCode?: string;
          message?: string;
          orderId?: string;
          positionId?: string;
        }>(c, "/trade", {
          method: "POST",
          body,
        });
        const ok = res.ok && DONE.has(res.data?.stringCode ?? "");
        const id = res.data?.positionId || res.data?.orderId;
        if (ok && id) {
          c.open = [...(c.open ?? []), { k, id: String(id), at: new Date().toISOString() }].slice(
            -30,
          );
          delete c.note;
          placed++;
        } else
          c.note = `The last trade (${plan.market}) wasn't placed: ${String(res.data?.message ?? res.status).slice(0, 120)}`;
        await saveCopy(admin, userId, c);
      }),
    );
  } catch (e) {
    console.warn("[member-copy] copying failed", (e as Error).message);
  }
  return placed;
}

/**
 * A signal finished: each member's copy of it closes (an order that never filled is cancelled). Their
 * broker's stop and take profit usually got there first; this catches the rest (a trail, the Boss's close).
 */
export async function closeMemberCopies(
  admin: Admin,
  signal: Parameters<typeof import("./signal-results.server").setupKey>[0],
): Promise<number> {
  let closed = 0;
  try {
    const { setupKey } = await import("./signal-results.server");
    const k = setupKey(signal);
    const members = await allOn(admin);
    for (const { userId, c } of members) {
      const mine = (c.open ?? []).filter((o) => o.k === k);
      if (!mine.length) continue;
      for (const o of mine) {
        const r = await memberApi<{ stringCode?: string }>(c, "/trade", {
          method: "POST",
          body: { actionType: "POSITION_CLOSE_ID", positionId: o.id },
        });
        if (!(r.ok && DONE.has(r.data?.stringCode ?? "")))
          await memberApi(c, "/trade", {
            method: "POST",
            body: { actionType: "ORDER_CANCEL", orderId: o.id },
          });
        closed++;
      }
      c.open = (c.open ?? []).filter((o) => o.k !== k);
      await saveCopy(admin, userId, c);
    }
  } catch (e) {
    console.warn("[member-copy] closing failed", (e as Error).message);
  }
  return closed;
}

/* ── The Copy Trader B0T card (members' own chat) ───────────────────── */

export const COPY_BUTTON = "📈 Copy trading";
export const isCopyCommand = (text: string) =>
  text.trim() === COPY_BUTTON || /^\/copy(?:trading)?(?:@\w+)?$/i.test(text.trim());

async function memberOfChat(admin: Admin, chatId: number): Promise<string | null> {
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("telegram_chat_id", chatId)
    .maybeSingle();
  return (data as { id?: string } | null)?.id ?? null;
}

const SITE = "https://ogbot.co.uk";

/** The member's copy card for their Telegram chat. */
export async function memberCopyPanel(admin: Admin, chatId: number, fresh = false) {
  const { memberCardButtons, memberCardText } = await import("./member-copy");
  const userId = await memberOfChat(admin, chatId).catch(() => null);
  if (!userId)
    return {
      text: "📈 Copy OG B0T's trades on your own MT5 account: ☁️ in the cloud with MetaApi (paid, your computer can be off) or 🖥 free on your own Windows PC (it must stay on).\n\nFirst link this Telegram to your OG B0T account: on ogbot.co.uk open Settings → OG B0T on Telegram → Connect Telegram, then send /copy again.",
      reply_markup: {
        inline_keyboard: [[{ text: "🔗 Open ogbot.co.uk", url: SITE + "/settings" }]],
      },
    };
  const v = await memberCopyView(admin, userId, fresh);
  // The free PC copier's steps follow whether the Windows app's download link is up.
  const zip = v.linked
    ? false
    : await import("./copier-keys.server")
        .then((m) => m.downloadUrl(admin))
        .then((u) => !!u)
        .catch(() => false);
  return { text: memberCardText(v, SITE, zip), reply_markup: memberCardButtons(v, SITE) };
}

/** A tap on the card ("mc:on", "mc:off", "mc:r25", "mc:r50", "mc:refresh"). */
export async function memberCopyTap(admin: Admin, fromId: number, data: string) {
  // Unlink Telegram from the Copy Trader B0T's menu (the Boss, 2026-12-06).
  if (data === "mc:unlinkyes" || data === "mc:unlinkno") {
    if (data === "mc:unlinkno")
      return {
        toast: "Kept linked",
        panel: { text: "👍 Still linked.", reply_markup: { inline_keyboard: [] } },
      };
    const { unlinkTelegramChat } = await import("./telegram-unlink.server");
    const done = await unlinkTelegramChat(admin, fromId).catch(() => false);
    return {
      toast: done ? "Unlinked" : "This Telegram wasn't linked",
      panel: {
        text: "🔓 Unlinked. To link an account, open Settings on ogbot.co.uk (signed in to the account you want), tap Connect Telegram, then START.",
        reply_markup: {
          inline_keyboard: [[{ text: "🌐 Open Settings", url: "https://ogbot.co.uk/settings" }]],
        },
      },
    };
  }
  const userId = await memberOfChat(admin, fromId).catch(() => null);
  if (!userId) return { toast: "Link your ogbot.co.uk account first.", panel: null };
  const c = await loadCopy(admin, userId);
  if (!c)
    return {
      toast: "Connect your MT5 account first.",
      panel: await memberCopyPanel(admin, fromId),
    };
  let toast = "";
  if (data === "mc:on" || data === "mc:off") {
    await setMemberCopy(admin, userId, { on: data === "mc:on" });
    toast = data === "mc:on" ? "✅ Copying is ON" : "⏸ Copying is OFF";
  } else if (data === "mc:r25" || data === "mc:r50") {
    const { bigBandAllowed } = await import("./member-copy");
    if (data === "mc:r50" && !bigBandAllowed(c.balance))
      return { toast: "50% needs an account balance over $500.", panel: null };
    await setMemberCopy(admin, userId, { risk: data === "mc:r50" ? 50 : 25 });
    toast = `Risk set to ${data === "mc:r50" ? 50 : 25}%`;
  } else toast = "Balance refreshed";
  return { toast, panel: await memberCopyPanel(admin, fromId, data === "mc:refresh") };
}
