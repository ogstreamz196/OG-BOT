// Signals off means off (the Boss, 2026-12-27: "dont do any signal calls when its turned off via telegram or
// anywhere", "news feeds off if signal is off"). Pure; signals-off.server.ts reads the switches.

/** Off: group posting is switched off (Telegram card or website) and EA MODE isn't trading by itself. */
export function signalsOff(posting: boolean, eaMode: boolean): boolean {
  return !posting && !eaMode;
}

/** Quiet: off, and nothing left to look after. An unknown count (a failed read) is never quiet. */
export function signalsQuiet(o: {
  posting: boolean;
  eaMode: boolean;
  liveSignals: number | null;
  liveTrades: number | null;
}): boolean {
  return signalsOff(o.posting, o.eaMode) && o.liveSignals === 0 && o.liveTrades === 0;
}

/** Reads that look after positions (the Boss's own trades too) are allowed even while quiet. */
export function safetyRead(path: string): boolean {
  return path === "/positions" || path === "/orders";
}
