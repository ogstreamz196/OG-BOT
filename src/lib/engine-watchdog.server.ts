// Runs the PC engine's watchdog (engine-watchdog.ts) from the cloud, so it still works when the PC is off: a
// Telegram message from OG B0T to the Boss when the PC goes quiet, when part of it fails, when the PC's AI fixed
// something by itself, and when it's back. Once per change, then a reminder an hour. Never throws.
import {
  alertText,
  engineHealth,
  shouldAlert,
  type AlertMemory,
} from "./engine-watchdog";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;
const MEMORY_KEY = "signals.engine.alert";

async function tellBosses(admin: Admin, text: string) {
  const { data: roles } = await admin.from("user_roles").select("user_id").in("role", ["boss", "admin"]);
  const ids = [...new Set(((roles ?? []) as { user_id: string }[]).map((r) => r.user_id))];
  if (!ids.length) return;
  const { data: profiles } = await admin.from("profiles").select("telegram_chat_id").in("id", ids);
  const chats = [
    ...new Set(((profiles ?? []) as { telegram_chat_id: number | null }[]).map((p) => p.telegram_chat_id).filter(Boolean)),
  ];
  const { telegramApi } = await import("./telegram-api.server");
  await Promise.all(
    chats.map((chat_id) =>
      telegramApi("sendMessage", { chat_id, text, parse_mode: "HTML", disable_web_page_preview: true }).catch(() => null),
    ),
  );
}

export async function watchEngine(admin: Admin, now = Date.now()): Promise<string> {
  try {
    const { readBeat } = await import("./signal-engine.server");
    const beat = await readBeat(admin);
    const h = engineHealth(beat, now);
    const { data } = await admin.from("site_content").select("value").eq("key", MEMORY_KEY).maybeSingle();
    let mem: AlertMemory | null = null;
    try {
      mem = JSON.parse((data as { value?: string } | null)?.value ?? "null");
    } catch {
      mem = null;
    }
    const keys = h.state === "trouble" ? h.issues.map((i) => i.key).sort() : [];
    const save = async (sentAt: number, fixAt?: string) => {
      const since = mem && mem.state === h.state ? mem.since : now;
      await admin.from("site_content").upsert(
        {
          key: MEMORY_KEY,
          value: JSON.stringify({ state: h.state, keys, sentAt, since, fixAt: fixAt ?? mem?.fixAt } satisfies AlertMemory),
          updated_at: new Date(now).toISOString(),
        },
        { onConflict: "key" },
      );
    };
    // A fix the PC's AI made by itself (tools/signal-engine/self-fix.ts), once each.
    const fix = beat?.fix;
    if (fix && fix.at !== mem?.fixAt) {
      const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      await tellBosses(
        admin,
        `<b>${fix.ok ? "🛠️ OG SIGNAL ENGINE fixed itself" : "🛠️ OG SIGNAL ENGINE tried a fix"}</b>\n` +
          `Problem: ${esc(fix.issue)}\nWhat it did: ${esc(fix.action)}\n${esc(fix.note ?? "")}`.trim(),
      );
      await save(mem?.sentAt ?? 0, fix.at);
      mem = { ...(mem ?? { state: h.state, keys, sentAt: 0, since: now }), fixAt: fix.at };
    }
    if (!shouldAlert(h, mem, now)) {
      if (!mem || mem.state !== h.state) await save(mem?.sentAt ?? 0);
      return h.state;
    }
    await tellBosses(admin, alertText(h, beat, mem, now));
    await save(now);
    return `alerted: ${h.state}`;
  } catch (e) {
    console.warn("[engine-watchdog]", e);
    return "failed";
  }
}
