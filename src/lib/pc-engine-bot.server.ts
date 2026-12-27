// The Boss's /pc card in the Copy Trader B0T: the OG SIGNAL ENGINE on his PC (signal-engine.ts), the same
// controls as the website's PC engine panel and the desktop app. Boss only.
import { engineSummary, isEngineCmd, type EngineCmd } from "./signal-engine";

type Admin = any;
type Button = { text: string; callback_data: string };
export type PcPanel = { text: string; reply_markup: { inline_keyboard: Button[][] } };

const ago = (iso?: string) => {
  const s = iso ? Math.round((Date.now() - Date.parse(iso)) / 1000) : NaN;
  if (!Number.isFinite(s)) return "never";
  return s < 90
    ? `${s}s ago`
    : s < 5400
      ? `${Math.round(s / 60)} min ago`
      : `${Math.round(s / 3600)} h ago`;
};

const POWER: Record<string, string> = {
  shutdown: "⏻ Shut down the PC",
  restart: "🔄 Restart the PC",
};

/** "/pc" or the 🖥️ PC button. Pure. */
export const isPcAsk = (text: string) => /^\/pc(@\w+)?\b|^🖥️\s*PC\b/i.test(text.trim());

/** The pairing code in "/pc 72PL-7AYT", if any. Pure. */
export function pairCodeIn(text: string): string | null {
  const m = /^\/pc(?:@\w+)?\s+([A-Za-z0-9]{4}[-\s]?[A-Za-z0-9]{4})\s*$/i.exec(text.trim());
  if (!m) return null;
  const s = (m[1] ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4)}` : null;
}

async function bossOk(admin: Admin, id: number) {
  const { isBossChat } = await import("./copy-settings-bot.server");
  return (await isBossChat(admin, id).catch(() => ({ ok: false }))).ok === true;
}

export async function pcPanel(admin: Admin, ask?: "shutdown" | "restart"): Promise<PcPanel> {
  const { engineState } = await import("./signal-engine.server");
  const s = await engineState(admin);
  const b = s.beat;
  const lines = [
    "🖥️ OG SIGNAL ENGINE",
    engineSummary(b, s.stopped, s.paired),
    s.stopKnown ? "" : "⚠️ Couldn't read whether the connection is on or off. Tap Refresh.",
    `Last heartbeat: ${ago(b?.at)}`,
    b?.scan ? `Scan: ${ago(b.scan.at)}${b.scan.ok ? "" : " ⚠️ failed"}` : "",
    b?.watch ? `Watch: ${ago(b.watch.at)}${b.watch.ok ? "" : " ⚠️ failed"}` : "",
    b?.powerAt ? `⏳ Power change at ${new Date(b.powerAt).toLocaleTimeString("en-GB")}` : "",
    b?.cmdNote ? `Last order: ${b.cmdNote}` : "",
    ask ? `\n${POWER[ask]}? The cloud takes over the signals straight away.` : "",
  ].filter(Boolean);
  const rows: Button[][] = ask
    ? [
        [
          { text: `✅ Yes, ${ask}`, callback_data: `pc:do:${ask}` },
          { text: "✖️ No", callback_data: "pc:refresh" },
        ],
      ]
    : [
        [
          s.stopped
            ? { text: "🟢 Connection ON", callback_data: "pc:on" }
            : { text: "⏸️ Connection OFF", callback_data: "pc:off" },
          { text: "▶️ Scan now", callback_data: "pc:do:scan" },
        ],
        [
          { text: POWER.shutdown, callback_data: "pc:ask:shutdown" },
          { text: POWER.restart, callback_data: "pc:ask:restart" },
        ],
        [
          { text: "✖️ Cancel shutdown", callback_data: "pc:do:cancel" },
          { text: "↻ Refresh", callback_data: "pc:refresh" },
        ],
        [{ text: "📊 Market records", callback_data: "pc:rec:show" }],
      ];
  return { text: lines.join("\n"), reply_markup: { inline_keyboard: rows } };
}

/** "/pc" from the Boss: the card. Null for anyone else. */
export async function pcReply(admin: Admin, chatId: number, text: string): Promise<PcPanel | null> {
  if (!isPcAsk(text) || !(await bossOk(admin, chatId))) return null;
  // "/pc 72PL-7AYT": approves the code the installer shows on the PC (same as Approve on the website).
  const code = pairCodeIn(text);
  if (code) {
    const { approveLink } = await import("./signal-engine.server");
    const ok = await approveLink(admin, code);
    const panel = await pcPanel(admin);
    return {
      ...panel,
      text: `${ok ? `✅ Approved ${code}: the PC finishes setting up in a few seconds.` : `⚠️ ${code} isn't waiting (codes last 15 minutes). Run the installer again for a new one.`}\n\n${panel.text}`,
    };
  }
  return pcPanel(admin);
}

/** A tap on the card ("pc:…"). */
export async function pcTap(
  admin: Admin,
  fromId: number,
  data: string,
): Promise<{ toast: string; panel: PcPanel | null }> {
  if (!(await bossOk(admin, fromId))) return { toast: "Boss only.", panel: null };
  const eng = await import("./signal-engine.server");
  const [, kind, arg] = data.split(":");
  // The daily market records card (signal plan step 8): show it, or the Boss's allow / stop / undo.
  if (kind === "rec") {
    const mr = await import("./market-record.server");
    const { parseRecTap } = await import("./market-record");
    const tap = parseRecTap(data);
    if (tap) await mr.setOverride(admin, tap.market, tap.session, tap.kind);
    return {
      toast: !tap
        ? "Market records"
        : tap.kind === "auto"
          ? `${tap.market}: back on automatic.`
          : tap.kind === "on"
            ? `${tap.market}: allowed in that session.`
            : `${tap.market}: stopped in that session.`,
      panel: await mr.recordsPanel(admin),
    };
  }
  if (kind === "on" || kind === "off") {
    await eng.setEngineStopped(admin, kind === "off");
    return {
      toast: kind === "off" ? "Connection off: the cloud runs the signals." : "Connection on.",
      panel: await pcPanel(admin),
    };
  }
  if (kind === "ask" && (arg === "shutdown" || arg === "restart"))
    return { toast: "Sure?", panel: await pcPanel(admin, arg) };
  if (kind === "do" && isEngineCmd(arg)) {
    await eng.sendEngineOrder(admin, arg as EngineCmd, "telegram");
    return { toast: "Sent: the PC picks it up within 10 seconds.", panel: await pcPanel(admin) };
  }
  return { toast: "Updated.", panel: await pcPanel(admin) };
}
