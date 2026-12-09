// The engine fixes itself (the Boss, 2026-12-09: "Lets incorporate self fixing using the local ai on my machine").
// When part of the engine keeps failing, the free AI on this PC reads the recent log and picks ONE action from a
// short, fixed list. It can only choose; it never writes or runs commands. Without the AI a simple rule picks.
// Every fix goes in the heartbeat (beat.fix) and the cloud tells the Boss on Telegram (engine-watchdog.server.ts).
// A PC that's switched off can't fix itself: the cloud takes the signals and messages the Boss instead.
import { readFileSync, statSync } from "fs";
import { leaseLocalAi } from "../../src/lib/local-ai";

export type FixAction = "restart-mt5-bridge" | "restart-local-ai" | "restart-engine" | "wait";
export const FIX_ACTIONS: Record<FixAction, string> = {
  "restart-mt5-bridge": "restart the MT5 price link",
  "restart-local-ai": "restart the free AI on the PC",
  "restart-engine": "restart OG SIGNAL ENGINE (it comes back by itself in a few seconds)",
  wait: "wait and keep watching (the problem looked temporary or outside the PC)",
};

export type Symptoms = {
  scanFails: number;
  watchFails: number;
  /** Minutes MT5 has been giving no prices (0 when fine). */
  mt5DownMin: number;
  aiDown: boolean;
};

/** Failing scans or watches in a row before a fix is tried; MT5 minutes without prices. */
export const SCAN_FAILS = 3;
export const WATCH_FAILS = 6;
export const MT5_DOWN_MIN = 10;
/** At most one fix this often, and at most one engine restart an hour. */
export const FIX_GAP_MS = 15 * 60_000;
export const RESTART_GAP_MS = 60 * 60_000;

/** What's wrong in words, or null when nothing needs a fix. Pure. */
export function issueOf(s: Symptoms): string | null {
  if (s.scanFails >= SCAN_FAILS) return `the signal scan failed ${s.scanFails} times in a row`;
  if (s.watchFails >= WATCH_FAILS) return `the trade watcher failed ${s.watchFails} times in a row`;
  if (s.mt5DownMin >= MT5_DOWN_MIN) return `MT5 gave no prices for ${s.mt5DownMin} minutes`;
  return null;
}

/** The rule used when the AI isn't there or answers nonsense. Pure. */
export function ruleFix(s: Symptoms): FixAction {
  if (s.mt5DownMin >= MT5_DOWN_MIN && s.scanFails < SCAN_FAILS) return "restart-mt5-bridge";
  if (s.scanFails >= SCAN_FAILS || s.watchFails >= WATCH_FAILS) return "restart-engine";
  return "wait";
}

/** Reads the AI's answer: only a listed action counts, and a restart too soon becomes "wait". Pure. */
export function pickFix(answer: string, s: Symptoms, lastRestart: number, now = Date.now()): FixAction {
  const said = (Object.keys(FIX_ACTIONS) as FixAction[]).find((a) => answer.toLowerCase().includes(a));
  let choice = said ?? ruleFix(s);
  if (choice === "restart-mt5-bridge" && s.mt5DownMin < MT5_DOWN_MIN) choice = ruleFix(s);
  if (choice === "restart-engine" && now - lastRestart < RESTART_GAP_MS) return "wait";
  return choice;
}

/** The last lines of the engine's log, with anything that looks like a key removed. */
export function recentLog(file: string, lines = 25): string {
  try {
    if (!statSync(file, { throwIfNoEntry: false })) return "";
    return readFileSync(file, "utf8")
      .split("\n")
      .slice(-lines)
      .map((l) => l.replace(/[A-Za-z0-9_\-]{32,}/g, "[hidden]").slice(0, 220))
      .join("\n");
  } catch {
    return "";
  }
}

/** Asks the PC's free AI to choose. Returns its raw answer, or "" when it's busy or not ready. */
export async function askLocalAi(issue: string, log: string): Promise<string> {
  const lease = leaseLocalAi();
  if (!lease) return "";
  try {
    const res = await fetch(lease.ai.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(lease.ai.timeoutMs * 2),
      body: JSON.stringify({
        model: lease.ai.model,
        temperature: 0,
        max_tokens: 20,
        messages: [
          {
            role: "system",
            content:
              "You look after a trading signal program on a Windows PC. Reply with exactly one of these words and nothing else: " +
              (Object.keys(FIX_ACTIONS) as FixAction[]).join(", ") +
              ". Choose restart-engine only for repeated errors in the program itself, restart-mt5-bridge for MetaTrader 5 price problems, restart-local-ai for AI problems, and wait for network, website or broker problems that a restart can't fix.",
          },
          { role: "user", content: `Problem: ${issue}.\nRecent log:\n${log.slice(-2000)}` },
        ],
      }),
    });
    if (!res.ok) return "";
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return j.choices?.[0]?.message?.content ?? "";
  } catch {
    return "";
  } finally {
    lease.release();
  }
}
