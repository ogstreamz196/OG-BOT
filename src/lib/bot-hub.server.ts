import {
  BACKUP_KIND,
  openTokens,
  planRestore,
  sealTokens,
  withoutSecrets,
  type BotBackup,
  type LiveBot,
} from "./bot-backup";
import { photoProblem } from "./bot-photo";
import {
  FLEET_UPDATES,
  MAIN_UPDATES,
  MAIN_WEBHOOK,
  TRADE_WEBHOOK,
  WORKER_UPDATES,
  webhookProblem,
  workerWebhook,
} from "./webhook-keeper.server";

type Admin = any;
type Reply<T = any> = { ok: boolean; result?: T; description?: string } | null;
export type Call = (method: string, body: Record<string, unknown>) => Promise<Reply>;

const WORKERS = "telegram_worker_bots";
const GROUPS = "telegram_managed_groups";
const FIELDS = "id,bot_id,name,username,role,instructions,enabled,webhook_connected";

export async function liveBots(admin: Admin): Promise<(LiveBot & { connected: boolean })[]> {
  const { data, error } = await admin.from(WORKERS).select(FIELDS).order("created_at");
  if (error) throw new Error("Worker list unavailable");
  return (data ?? []).map((b: any) => ({
    id: b.id,
    botId: Number(b.bot_id),
    username: b.username,
    name: b.name,
    role: b.role,
    instructions: b.instructions,
    enabled: b.enabled,
    connected: b.webhook_connected,
  }));
}

/** How to reach a bot: "main", "trade", or a worker's id. Null when it isn't set up. */
export async function callerFor(admin: Admin, bot: string, key: string): Promise<Call | null> {
  if (bot === "main") return (await import("./telegram-api.server")).telegramApi as Call;
  if (bot === "trade") {
    const w = await import("./telegram-worker.server");
    return w.workerConfigured() ? (w.workerApi as Call) : null;
  }
  const { data } = await admin.from(WORKERS).select("token_ciphertext").eq("id", bot).maybeSingle();
  if (!data || !key) return null;
  const f = await import("./telegram-fleet.server");
  const token = await f.openToken(data.token_ciphertext, key);
  return (method, body) => f.botApi(token, method, body);
}

export type BotFace = {
  answering: boolean;
  username: string | null;
  about: string;
  description: string;
  waiting: number;
  problem: string | null;
  /** Telegram's own group settings for the bot. Null when Telegram didn't say. */
  readsAllGroupMessages: boolean | null;
  canBeAddedToGroups: boolean | null;
};
/** Where a bot's messages should go, as the 15-minute webhook check expects. */
type Expected = { url: string; updates: string[] };
export const expectedHook = (bot: string): Expected =>
  bot === "main"
    ? { url: MAIN_WEBHOOK, updates: MAIN_UPDATES }
    : bot === "trade"
      ? { url: TRADE_WEBHOOK, updates: WORKER_UPDATES }
      : { url: workerWebhook(bot), updates: FLEET_UPDATES };

/** What Telegram says about a bot now, judged by the same rule as the 15-minute check. Reads only. */
export async function readFace(call: Call | null, expected: Expected): Promise<BotFace> {
  const none = {
    answering: false,
    username: null,
    about: "",
    description: "",
    waiting: 0,
    readsAllGroupMessages: null,
    canBeAddedToGroups: null,
  };
  if (!call) return { ...none, problem: "Not set up on the server" };
  const [me, hook, about, description] = await Promise.all(
    ["getMe", "getWebhookInfo", "getMyShortDescription", "getMyDescription"].map((m) =>
      call(m, {}).catch(() => null),
    ),
  );
  if (!me?.ok) return { ...none, problem: me?.description ?? "Telegram didn't answer" };
  const trouble = hook?.ok ? webhookProblem(hook.result, expected) : null;
  return {
    answering: true,
    username: me.result?.username ?? null,
    about: about?.result?.short_description ?? "",
    description: description?.result?.description ?? "",
    waiting: hook?.result?.pending_update_count ?? 0,
    problem: !hook?.ok
      ? "Couldn't check its connection"
      : !hook.result?.url
        ? "Not connected: it gets no messages"
        : trouble && `Connection trouble: ${trouble}`,
    readsAllGroupMessages: me.result?.can_read_all_group_messages ?? null,
    canBeAddedToGroups: me.result?.can_join_groups ?? null,
  };
}

/** A bot's own token, for the two things a plain call can't do: fetch its picture and upload a new one. Server only. */
export async function tokenFor(admin: Admin, bot: string, key: string): Promise<string | null> {
  if (bot === "main") return process.env.OG_BOT_TOKEN || null;
  if (bot === "trade") return process.env.SIGNALS_BOT_TOKEN || null;
  const { data } = await admin.from(WORKERS).select("token_ciphertext").eq("id", bot).maybeSingle();
  if (!data || !key) return null;
  return (await import("./telegram-fleet.server")).openToken(data.token_ciphertext, key);
}

export type BotCommand = { command: string; description: string };
export type BotLook = {
  /** The name on its Telegram profile. */
  name: string;
  /** Its picture, small, ready for an <img>. Null when it has none or it couldn't be fetched. */
  photo: string | null;
  /** Its "/" menus as Telegram holds them now, one per kind of chat that has its own. */
  menus: { where: string; commands: BotCommand[] }[];
  /** The button beside the message box. */
  menuButton: { kind: "commands" | "default" } | { kind: "web_app"; text: string; url: string };
  /** False when the picture can only be changed in BotFather (the bot is reached without its token). */
  canSetPhoto: boolean;
};

const PICTURE_MAX = 300_000;
const SCOPES: { where: string; scope: Record<string, unknown> }[] = [
  { where: "Everyone", scope: { type: "default" } },
  { where: "Private chats", scope: { type: "all_private_chats" } },
  { where: "Groups", scope: { type: "all_group_chats" } },
];

async function readPicture(call: Call, token: string | null, botId: unknown) {
  if (!token || !botId) return null;
  const photos = await call("getUserProfilePhotos", { user_id: botId, limit: 1 }).catch(() => null);
  const sizes: { file_id: string; width: number }[] = photos?.result?.photos?.[0] ?? [];
  const pick = sizes.find((s) => s.width >= 160) ?? sizes[sizes.length - 1];
  if (!pick) return null;
  const file = await call("getFile", { file_id: pick.file_id }).catch(() => null);
  const path = file?.result?.file_path;
  if (typeof path !== "string" || !path) return null;
  try {
    // Never log this address: it carries the token.
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${path}`);
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!bytes.length || bytes.length > PICTURE_MAX) return null;
    return `data:image/jpeg;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

/** How a bot looks in Telegram now: name, picture, "/" menus and menu button. Reads only. */
export async function readLook(
  call: Call | null,
  token: string | null,
  myChat: number | null,
): Promise<BotLook> {
  const none: BotLook = {
    name: "",
    photo: null,
    menus: [],
    menuButton: { kind: "default" },
    canSetPhoto: false,
  };
  if (!call) return none;
  const scopes = myChat
    ? [...SCOPES, { where: "Your own chat", scope: { type: "chat", chat_id: myChat } }]
    : SCOPES;
  const [me, name, button, ...lists] = await Promise.all([
    call("getMe", {}).catch(() => null),
    call("getMyName", {}).catch(() => null),
    call("getChatMenuButton", {}).catch(() => null),
    ...scopes.map((s) => call("getMyCommands", { scope: s.scope }).catch(() => null)),
  ]);
  if (!me?.ok) return none;
  // A kind of chat with no menu of its own, or the same one as above it, isn't listed twice.
  const menus: BotLook["menus"] = [];
  lists.forEach((l, i) => {
    const commands: BotCommand[] = (Array.isArray(l?.result) ? l.result : [])
      .filter((c: any) => typeof c?.command === "string")
      .map((c: any) => ({ command: c.command, description: String(c.description ?? "") }));
    const same = JSON.stringify(commands);
    if (commands.length && !menus.some((m) => JSON.stringify(m.commands) === same))
      menus.push({ where: scopes[i].where, commands });
  });
  const b = button?.result;
  return {
    name: name?.result?.name || me.result?.first_name || "",
    photo: await readPicture(call, token, me.result?.id),
    menus,
    menuButton:
      b?.type === "web_app" && b.web_app?.url
        ? { kind: "web_app", text: String(b.text ?? ""), url: String(b.web_app.url) }
        : { kind: b?.type === "commands" ? "commands" : "default" },
    canSetPhoto: !!token,
  };
}

/** Gives a bot a new picture. Telegram only takes a fresh upload, so this is the one call made with the token directly. */
export async function setPhoto(token: string, jpeg: Uint8Array) {
  const problem = photoProblem(jpeg);
  if (problem) throw new Error(problem);
  const form = new FormData();
  form.append("photo", JSON.stringify({ type: "static", photo: "attach://picture" }));
  form.append("picture", new Blob([jpeg as BlobPart], { type: "image/jpeg" }), "picture.jpg");
  // Never log this address: it carries the token.
  const res = await fetch(`https://api.telegram.org/bot${token}/setMyProfilePhoto`, {
    method: "POST",
    body: form,
  }).catch(() => null);
  if (!res) throw new Error("Telegram could not be reached");
  const said = (await res.json().catch(() => null)) as {
    ok?: boolean;
    description?: string;
  } | null;
  if (res.ok && said?.ok) return { ok: true };
  throw new Error(
    (said?.description ?? "Telegram didn't take the picture").split(token).join("[redacted]"),
  );
}

/** Telegram's ways of saying the bot isn't in that group (any more). */
const NOT_THERE =
  /not a member|was kicked|chat not found|chat was deleted|group chat was upgraded/i;

/**
 * Takes a bot out for good: disconnected, out of its Telegram groups, then the row. The typed name
 * must match. `stuck` names the groups it couldn't leave, so they can be put right by hand.
 */
export async function removeBot(admin: Admin, id: string, typed: string, key: string) {
  const { data: bot } = await admin.from(WORKERS).select("id,name").eq("id", id).maybeSingle();
  if (!bot) throw new Error("That bot is already gone");
  if (typed.trim() !== bot.name) throw new Error("The name doesn't match, so nothing was removed");
  const call = await callerFor(admin, id, key).catch(() => null);
  const { data: groups, error: groupsError } = await admin
    .from(GROUPS)
    .select("chat_id,chat_title,active_workers");
  if (groupsError) throw new Error("Couldn't read its groups, so nothing was removed");
  const off = await call?.("deleteWebhook", { drop_pending_updates: false }).catch(() => null);
  const stuck: string[] = [];
  for (const g of groups ?? []) {
    const active = (g.active_workers ?? []).includes(id);
    // It can still sit in a group it was switched off in, so every managed group is tried.
    if (active || off?.ok) {
      const left = await call?.("leaveChat", { chat_id: g.chat_id }).catch(() => null);
      if (!left?.ok && !NOT_THERE.test(left?.description ?? ""))
        stuck.push(g.chat_title || String(g.chat_id));
    }
    if (!active) continue;
    const { error } = await admin.rpc("set_telegram_worker", {
      p_chat: g.chat_id,
      p_worker: id,
      p_on: false,
    });
    if (error) throw new Error("Couldn't take it out of a group. Try again.");
  }
  const { error } = await admin.from(WORKERS).delete().eq("id", id);
  if (error) throw new Error("Its settings couldn't be removed. Try again.");
  return { name: bot.name as string, disconnected: !!off?.ok, stuck };
}

/** Everything the backup file holds. Tokens only when there's a passphrase, and only locked with it. */
export async function makeBackup(
  admin: Admin,
  passphrase: string | null,
  key: string,
): Promise<BotBackup> {
  const bots = await liveBots(admin);
  const [groups, copy] = await Promise.all([
    admin.from(GROUPS).select("chat_id,chat_title,active_workers"),
    admin.from("site_content").select("value").eq("key", "copy.settings").maybeSingle(),
  ]);
  if (groups.error || copy.error)
    throw new Error("Some settings couldn't be read, so no backup was made");
  let tokens: BotBackup["tokens"] = null;
  if (passphrase) {
    if (!key) throw new Error("Secure bot storage unavailable");
    const { data, error } = await admin.from(WORKERS).select("bot_id,token_ciphertext");
    if (error) throw new Error("The tokens couldn't be read, so no backup was made");
    const { openToken } = await import("./telegram-fleet.server");
    const open: Record<string, string> = {};
    for (const b of data ?? []) open[String(b.bot_id)] = await openToken(b.token_ciphertext, key);
    tokens = await sealTokens(open, passphrase);
  }
  let settings = copy.data?.value;
  if (typeof settings === "string") {
    try {
      settings = JSON.parse(settings);
    } catch {
      settings = null;
    }
  }
  return {
    kind: BACKUP_KIND,
    version: 1,
    savedAt: new Date().toISOString(),
    bots: bots.map(({ connected: _c, ...b }) => b),
    groups: (groups.data ?? [])
      .filter((g: any) => g.chat_id < 0)
      .map((g: any) => ({
        chatId: String(g.chat_id),
        title: g.chat_title,
        workers: g.active_workers ?? [],
      })),
    copySettings: withoutSecrets(settings ?? null),
    tokens,
  };
}

/** Puts a backup back. With apply off it only says what would change. Never removes a bot, never touches trading. */
export async function restoreBackup(
  admin: Admin,
  backup: BotBackup,
  opts: { passphrase: string | null; apply: boolean; userId: string; key: string },
) {
  const tokens =
    backup.tokens && opts.passphrase ? await openTokens(backup.tokens, opts.passphrase) : null;
  const live = await liveBots(admin);
  const steps = planRestore(backup, live, !!tokens).map((s) =>
    s.action === "add" && !tokens?.[String(s.botId)] ? { ...s, action: "needs_token" as const } : s,
  );
  if (!opts.apply) return { steps, problems: [] as string[], applied: false };
  const problems: string[] = [];
  const f = await import("./telegram-fleet.server");
  const idNow = new Map(live.map((l) => [l.botId, l.id]));
  for (const step of steps) {
    const b = backup.bots.find((x) => x.botId === step.botId)!;
    const fields = {
      name: b.name,
      role: b.role,
      instructions: b.instructions,
      enabled: b.enabled,
      updated_at: new Date().toISOString(),
    };
    if (step.action === "change") {
      const { error } = await admin.from(WORKERS).update(fields).eq("bot_id", b.botId);
      if (error) problems.push(`${b.name}: couldn't be changed`);
    } else if (step.action === "needs_token") {
      problems.push(`${b.name}: add it with its token, it isn't in this backup`);
    } else if (step.action === "add") {
      const token = tokens![String(b.botId)];
      const me = await f.botApi<{ id: number; username: string }>(token, "getMe", {});
      if (!me.ok || me.result?.id !== b.botId) {
        problems.push(`${b.name}: Telegram no longer accepts its token`);
        continue;
      }
      const { error } = await admin.from(WORKERS).insert({
        id: b.id,
        bot_id: b.botId,
        username: me.result.username,
        ...fields,
        token_ciphertext: await f.sealToken(token, opts.key),
        created_by: opts.userId,
      });
      if (error) {
        problems.push(`${b.name}: couldn't be added`);
        continue;
      }
      idNow.set(b.botId, b.id);
      const hook = await f.botApi(token, "setWebhook", {
        url: `https://ogbot.co.uk/api/public/worker-bots/${b.id}`,
        secret_token: f.fleetSecret(b.id, opts.key),
        allowed_updates: FLEET_UPDATES,
      });
      await admin.from(WORKERS).update({ webhook_connected: hook.ok }).eq("id", b.id);
      if (!hook.ok) problems.push(`${b.name}: added, but not connected. Press Reconnect.`);
    }
  }
  // Groups it worked in: only switched back on, never off, and only where OG B0T is still registered.
  for (const g of backup.groups)
    for (const w of g.workers) {
      const old = backup.bots.find((b) => b.id === w);
      const worker = w === "trade" ? w : old && idNow.get(old.botId);
      if (!worker) continue;
      const { error } = await admin.rpc("set_telegram_worker", {
        p_chat: Number(g.chatId),
        p_worker: worker,
        p_on: true,
      });
      if (error) problems.push(`${g.title ?? g.chatId}: OG B0T isn't registered there any more`);
    }
  return { steps, problems, applied: true };
}
