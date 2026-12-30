import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { backupSchema, PASSPHRASE_MIN } from "./bot-backup";
import { requireBossOnly, requireFleetBoss } from "./telegram-fleet-access";

/** The Bots page (/bots, also OG Messenger's Bots tab): every bot, checked on the server each time. */
const key = () => process.env["TELEGRAM_CREDENTIAL_KEY"] ?? "";
const db = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const botRef = z.union([z.enum(["main", "trade"]), z.string().uuid()]);
const passphrase = z.string().min(PASSPHRASE_MIN).max(200).nullable();

export const getBotHub = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireFleetBoss(context);
    const admin = await db();
    const hub = await import("./bot-hub.server");
    const { loadBotAdmins } = await import("./bot-admins.server");
    const { EXTERNAL_WORKERS } = await import("./telegram-external-workers");
    const { OG_SYSTEMS } = await import("./og-systems");
    const [workers, admins, boss, main, trade] = await Promise.all([
      hub.liveBots(admin),
      loadBotAdmins(admin),
      requireBossOnly(context).then(
        () => true,
        () => false,
      ),
      hub.callerFor(admin, "main", key()).then((c) => hub.readFace(c, hub.expectedHook("main"))),
      hub.callerFor(admin, "trade", key()).then((c) => hub.readFace(c, hub.expectedHook("trade"))),
    ]);
    const faces = await Promise.all(
      workers.map(async (w) =>
        hub.readFace(
          await hub.callerFor(admin, w.id, key()).catch(() => null),
          hub.expectedHook(w.id),
        ),
      ),
    );
    return {
      boss,
      main,
      trade,
      workers: workers.map((w, i) => ({ ...w, face: faces[i] })),
      external: EXTERNAL_WORKERS,
      systems: OG_SYSTEMS,
      admins,
    };
  });

export const updateBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      id: z.string().uuid(),
      name: z
        .string()
        .trim()
        .min(2)
        .max(60)
        .regex(/^[^@\n]+$/),
      role: z.enum(["trade", "assistant", "copy"]),
      instructions: z.string().trim().max(2000),
    }),
  )
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const { id, ...fields } = data;
    const { data: row, error } = await (
      await db()
    )
      .from("telegram_worker_bots")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error || !row) throw new Error("The settings couldn't be saved");
    return { ok: true };
  });

/** The bot's own words on Telegram: the line on its profile, and what people read before they press Start. */
export const updateBotFace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      bot: botRef,
      about: z.string().trim().max(120),
      description: z.string().trim().max(512),
    }),
  )
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const { callerFor } = await import("./bot-hub.server");
    const call = await callerFor(await db(), data.bot, key());
    if (!call) throw new Error("That bot isn't set up");
    const a = await call("setMyShortDescription", { short_description: data.about });
    const d = await call("setMyDescription", { description: data.description });
    if (!a?.ok || !d?.ok)
      throw new Error(a?.description ?? d?.description ?? "Telegram didn't save it");
    return { ok: true };
  });

/** How one bot looks in Telegram now: its picture, name, "/" menus and menu button. Reads only. */
export const getBotLook = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ bot: botRef }))
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const admin = await db();
    const hub = await import("./bot-hub.server");
    const [call, token, me] = await Promise.all([
      hub.callerFor(admin, data.bot, key()).catch(() => null),
      hub.tokenFor(admin, data.bot, key()).catch(() => null),
      admin.from("profiles").select("telegram_chat_id").eq("id", context.userId).maybeSingle(),
    ]);
    return hub.readLook(call, token, Number(me.data?.telegram_chat_id) || null);
  });

/** A new picture for a bot. The browser sends a square JPG; it is checked again here before Telegram gets it. */
export const setBotPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      bot: botRef,
      jpeg: z
        .string()
        .min(100)
        .max(1_300_000)
        .regex(/^[A-Za-z0-9+/]+={0,2}$/),
    }),
  )
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const hub = await import("./bot-hub.server");
    const token = await hub.tokenFor(await db(), data.bot, key()).catch(() => null);
    if (!token) throw new Error("This bot's picture can only be changed in BotFather");
    return hub.setPhoto(token, new Uint8Array(Buffer.from(data.jpeg, "base64")));
  });

/** A test line to whoever pressed the button, in their own chat. Never to a group or a member. */
export const testBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ bot: botRef }))
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const admin = await db();
    const { data: me } = await admin
      .from("profiles")
      .select("telegram_chat_id")
      .eq("id", context.userId)
      .maybeSingle();
    if (!me?.telegram_chat_id) throw new Error("Connect your Telegram in Settings first");
    const { callerFor } = await import("./bot-hub.server");
    const call = await callerFor(admin, data.bot, key());
    const res = await call?.("sendMessage", {
      chat_id: me.telegram_chat_id,
      text: "Test from your Bots page. All good.",
    });
    if (!res?.ok)
      throw new Error(
        res?.description ?? "It couldn't message you. Press Start in its chat first.",
      );
    return { ok: true };
  });

export const removeFleetBot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ id: z.string().uuid(), typedName: z.string().max(80) }))
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const { removeBot } = await import("./bot-hub.server");
    return removeBot(await db(), data.id, data.typedName, key());
  });

export const exportBots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ passphrase }))
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    const { makeBackup } = await import("./bot-hub.server");
    return { file: JSON.stringify(await makeBackup(await db(), data.passphrase, key()), null, 2) };
  });

export const restoreBots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.object({ file: z.string().max(2_000_000), passphrase, apply: z.boolean() }))
  .handler(async ({ context, data }) => {
    await requireFleetBoss(context);
    let raw: unknown;
    try {
      raw = JSON.parse(data.file);
    } catch {
      raw = null;
    }
    const parsed = backupSchema.safeParse(raw);
    if (!parsed.success) throw new Error("That isn't a bots backup file");
    const { restoreBackup } = await import("./bot-hub.server");
    return restoreBackup(await db(), parsed.data, {
      passphrase: data.passphrase,
      apply: data.apply,
      userId: context.userId,
      key: key(),
    });
  });

/** Who else runs the bots. The Boss only: someone on the list can't add others. */
export const setBotAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    z.object({
      telegramId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      name: z.string().trim().max(64),
      on: z.boolean(),
    }),
  )
  .handler(async ({ context, data }) => {
    await requireBossOnly(context);
    const admin = await db();
    const { BOT_ADMINS_KEY, readBotAdmins } = await import("./bot-admins.server");
    // An unreadable list is never written over.
    const { data: row, error: readError } = await admin
      .from("site_content")
      .select("value")
      .eq("key", BOT_ADMINS_KEY)
      .maybeSingle();
    if (readError) throw new Error("The list couldn't be read, so nothing changed");
    const rest = readBotAdmins(row?.value).filter((a) => a.telegramId !== data.telegramId);
    const next = [...rest];
    if (data.on) {
      const { data: member, error: linkError } = await admin
        .from("profiles")
        .select("id")
        .eq("telegram_chat_id", data.telegramId)
        .maybeSingle();
      if (linkError) throw new Error("Their account couldn't be checked, so nothing changed");
      if (!member?.id)
        throw new Error("That Telegram number isn't linked to a member yet. They link it first");
      next.push({
        telegramId: data.telegramId,
        userId: member.id,
        name: data.name,
        addedAt: new Date().toISOString(),
      });
    }
    const { error } = await admin
      .from("site_content")
      .upsert(
        { key: BOT_ADMINS_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() },
        { onConflict: "key" },
      );
    if (error) throw new Error("The list couldn't be saved");
    const { forgetCached } = await import("./server-cache");
    forgetCached(BOT_ADMINS_KEY);
    return { admins: next };
  });
