// App notifications without Telegram (the Boss's to-do, 2026-12-05): the switches a member has, and the
// wording of each notification. Pure, so it can be tested; sending is push.server.ts, the hub keeps the
// devices and keys (Edge Function ogstreamz-push).

export const PUSH_KINDS = ["signal", "tp", "stop", "closed", "days"] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

export const PUSH_LABELS: Record<PushKind, { label: string; hint: string }> = {
  signal: { label: "New signal", hint: "Every new OG B0T signal" },
  tp: { label: "Take profit hit", hint: "A signal reached its target" },
  stop: { label: "Stop hit", hint: "A signal hit its stop loss" },
  closed: { label: "My trades", hint: "Your bot closed a trade, with the result" },
  days: { label: "Days running out", hint: "3 days or fewer of bot access left" },
};

export type PushPrefs = Record<PushKind, boolean>;
export const DEFAULT_PREFS: PushPrefs = { signal: true, tp: true, stop: true, closed: true, days: true };

/** Stored switches with anything missing turned on. Pure. */
export function prefsFrom(v: unknown): PushPrefs {
  const out = { ...DEFAULT_PREFS };
  if (v && typeof v === "object")
    for (const k of PUSH_KINDS) {
      const x = (v as Record<string, unknown>)[k];
      if (typeof x === "boolean") out[k] = x;
    }
  return out;
}

export type PushMessage = { kind: PushKind; title: string; body: string; url: string; tag: string };

const money = (n: number) =>
  `${n >= 0 ? "+" : "−"}$${Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A new signal. Pure. */
export function signalPush(s: {
  id: string;
  label: string;
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  tp1: number;
}): PushMessage {
  return {
    kind: "signal",
    title: `${s.direction === "BUY" ? "🟢 BUY" : "🔴 SELL"} ${s.label}`,
    body: `Entry ${s.entry} · Stop ${s.stop} · TP ${s.tp1}`,
    url: "/signals",
    tag: s.id,
  };
}

/** A signal reached a target or its stop. Pure. */
export function outcomePush(s: {
  id: string;
  label: string;
  direction: "BUY" | "SELL";
  status: string;
}): PushMessage | null {
  const tp = /^tp([123])$/.exec(s.status);
  if (tp)
    return {
      kind: "tp",
      title: `🎯 ${s.label} hit take profit ${tp[1]}`,
      body: `The ${s.direction.toLowerCase()} signal reached its target.`,
      url: "/results",
      tag: `${s.id}-tp${tp[1]}`,
    };
  if (s.status === "stopped")
    return {
      kind: "stop",
      title: `🛑 ${s.label} hit its stop`,
      body: `The ${s.direction.toLowerCase()} signal closed at its stop loss.`,
      url: "/results",
      tag: `${s.id}-stop`,
    };
  return null;
}

/** The member's bot closed a trade. Pure. */
export function closedPush(t: { id: string; symbol: string; direction: "BUY" | "SELL"; net: number }): PushMessage {
  return {
    kind: "closed",
    title: `${t.net >= 0 ? "✅" : "🔻"} ${t.symbol} ${t.direction.toLowerCase()} closed ${money(t.net)}`,
    body: "Your OG SIGNAL BOT closed this trade (after the spread).",
    url: "/results",
    tag: `closed-${t.id}`,
  };
}

/** Bot access running out. Pure. */
export function daysPush(days: number, expiresAt: string): PushMessage {
  return {
    kind: "days",
    title: days <= 0 ? "⛔ Your bot access has run out" : `⏳ ${days} day${days === 1 ? "" : "s"} of bot access left`,
    body: "Renew on the Bot page so copying doesn't stop.",
    url: "/copier",
    tag: `days-${expiresAt}`,
  };
}
