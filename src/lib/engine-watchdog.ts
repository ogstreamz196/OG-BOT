// The PC engine's watchdog (the Boss, 2026-12-09: "If pc goes quiet then send me notifications on telegram og bot.
// Let me know whats happening and suggest a fix"). Pure: reads the heartbeat, says what's wrong in plain words and
// what to do. engine-watchdog.server.ts runs it from the cloud every minute and sends the Telegram message.
import { ENGINE_STALE_MS, type EngineBeat } from "./signal-engine";

/** A part of the PC is failing: scan or watch erroring, MT5 not connected, or scans stopped while it's on. */
export type EngineIssue = { key: string; what: string; fix: string };

export type EngineHealth =
  | { state: "ok" }
  | { state: "paused" }
  | { state: "quiet"; lastSeenMs: number; what: string; fix: string[] }
  | { state: "trouble"; issues: EngineIssue[] };

/** How long a scan may be silent while the PC still beats before it counts as stuck. */
export const SCAN_STUCK_MS = 5 * 60_000;
/** While still quiet or in trouble, a reminder this often. */
export const REMIND_MS = 60 * 60_000;

const ago = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m < 1 ? "under a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

/** What's going on with the PC engine. Pure. */
export function engineHealth(beat: EngineBeat | null, now = Date.now()): EngineHealth {
  if (!beat) return { state: "ok" }; // never paired: nothing to watch
  if (beat.paused) return { state: "paused" };
  const at = Date.parse(beat.at);
  if (!Number.isFinite(at)) return { state: "ok" };
  const quietFor = now - at;
  if (quietFor >= ENGINE_STALE_MS) {
    const power = beat.powerAt ? Date.parse(beat.powerAt) : NaN;
    const planned = Number.isFinite(power) && Math.abs(power - at) < 15 * 60_000;
    const what = planned
      ? `It had a restart or shut down planned for ${new Date(power).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })}.`
      : beat.scan && !beat.scan.ok
        ? "Its last scan had failed just before it went quiet, so the engine probably crashed."
        : "Its last scan was fine, so the PC most likely switched off, went to sleep, lost its internet, or the engine window was closed.";
    return {
      state: "quiet",
      lastSeenMs: quietFor,
      what,
      fix: [
        "Check the NUC has power and its light is on, and that the internet is working.",
        "If it's on, open OG SIGNAL ENGINE from the desktop or Start menu (it restarts itself and picks up the latest version).",
        "If the window keeps closing, restart the PC once: it starts by itself with Windows.",
        beat.mac
          ? `If it's off: wake it with a Wake-on-LAN app on your phone while on the home Wi-Fi, or from outside with your router's app if it can (MAC ${beat.mac}${beat.lanIp ? `, IP ${beat.lanIp}` : ""}).`
          : "If it's off and you're away, ask someone at home to switch the NUC on.",
      ],
    };
  }
  const issues: EngineIssue[] = [];
  const fresh = (iso?: string) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(t) && now - t < SCAN_STUCK_MS;
  };
  if (beat.scan && fresh(beat.scan.at) && !beat.scan.ok)
    issues.push({
      key: "scan",
      what: `The signal scan is failing${beat.scan.note ? `: ${beat.scan.note.slice(0, 140)}` : ""}.`,
      fix: "It retries every minute and the PC's AI tries a safe fix. If it lasts, restart OG SIGNAL ENGINE.",
    });
  if (beat.scan && !fresh(beat.scan.at))
    issues.push({
      key: "scan-stuck",
      what: `The PC is on but hasn't finished a scan for ${ago(now - Date.parse(beat.scan.at))}.`,
      fix: "Restart OG SIGNAL ENGINE. If it happens again, restart the PC.",
    });
  if (beat.watch && fresh(beat.watch.at) && !beat.watch.ok)
    issues.push({
      key: "watch",
      what: `The trade watcher is failing${beat.watch.note ? `: ${beat.watch.note.slice(0, 140)}` : ""}.`,
      fix: "It retries every 20 seconds. If it lasts, restart OG SIGNAL ENGINE.",
    });
  if (beat.mt5 && !beat.mt5.ok)
    issues.push({
      key: "mt5",
      what: `MT5 on the PC isn't giving prices: ${beat.mt5.note.slice(0, 120)}.`,
      fix: "Open MetaTrader 5 on the NUC and log in to your Vantage account. The signals use the cloud's prices until then.",
    });
  return issues.length ? { state: "trouble", issues } : { state: "ok" };
}

/** The alert's memory between runs (site_content `signals.engine.alert`). */
export type AlertMemory = { state: string; keys: string[]; sentAt: number; since: number; fixAt?: string };

/** Whether to send a message now, given what was last sent. Pure. */
export function shouldAlert(h: EngineHealth, mem: AlertMemory | null, now = Date.now()): boolean {
  const keys = h.state === "trouble" ? h.issues.map((i) => i.key).sort() : [];
  if (!mem) return h.state === "quiet" || h.state === "trouble";
  const changed = mem.state !== h.state || keys.join() !== [...mem.keys].sort().join();
  if (changed) return h.state !== "paused" && !(h.state === "ok" && mem.state === "paused");
  return (h.state === "quiet" || h.state === "trouble") && now - mem.sentAt >= REMIND_MS;
}

const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The Telegram message (HTML). Pure. */
export function alertText(h: EngineHealth, beat: EngineBeat | null, mem: AlertMemory | null, now = Date.now()): string {
  const pc = esc(beat?.host ?? "your PC");
  if (h.state === "quiet")
    return [
      `<b>🔴 OG SIGNAL ENGINE: ${pc} has gone quiet</b>`,
      `Last heard from ${ago(h.lastSeenMs)} ago.`,
      esc(h.what),
      "",
      "✅ <b>Signals haven't stopped:</b> the cloud took over and is scanning and watching trades.",
      "",
      "<b>Suggested fix:</b>",
      ...h.fix.map((f, i) => `${i + 1}. ${esc(f)}`),
    ].join("\n");
  if (h.state === "trouble")
    return [
      `<b>🟠 OG SIGNAL ENGINE on ${pc} needs a look</b>`,
      ...h.issues.flatMap((i) => [`• ${esc(i.what)}`, `  <i>Fix: ${esc(i.fix)}</i>`]),
    ].join("\n");
  const was = mem?.state === "quiet" ? `quiet for ${ago(now - mem.since)}` : "having trouble";
  return `<b>🟢 OG SIGNAL ENGINE on ${pc} is back</b>\nIt was ${was}. The PC is running the signals again.`;
}
