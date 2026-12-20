// The live stream page's extras (the Boss, 2026-12-09: "Improve everything… make it super appealing n tempting"):
// a pop-up when a trade opens or closes, a scrolling ticker with the calls to action, the market sessions that
// are open, and a countdown to the next signal. All from data the page already has: nothing invented, and the
// risk line stays on screen.
import { useEffect, useRef, useState } from "react";
import { signedPct, type LiveBoard, type LiveOrder } from "@/lib/live-board";
import { cn } from "@/lib/utils";

export const EXTRAS_CSS = `
@keyframes og-ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@keyframes og-pop { 0% { transform: translateY(-30px) scale(.9); opacity: 0; } 12% { transform: translateY(0) scale(1.03); opacity: 1; } 18% { transform: scale(1); } 85% { opacity: 1; } 100% { opacity: 0; transform: translateY(-10px); } }
@keyframes og-flash-up { 0% { box-shadow: 0 0 0 0 rgba(34,197,94,.9); } 100% { box-shadow: 0 0 0 14px rgba(34,197,94,0); } }
@keyframes og-flash-down { 0% { box-shadow: 0 0 0 0 rgba(239,68,68,.9); } 100% { box-shadow: 0 0 0 14px rgba(239,68,68,0); } }
.og-ticker { animation: og-ticker 60s linear infinite; }
.og-pop { animation: og-pop 7s ease-out forwards; }
.og-flash-up { animation: og-flash-up .9s ease-out; }
.og-flash-down { animation: og-flash-down .9s ease-out; }
.og-live-lite .og-ticker { animation-duration: 240s; }
@media (prefers-reduced-motion: reduce) { .og-ticker, .og-pop, .og-flash-up, .og-flash-down { animation: none; } }
`;

type Pop = { id: number; tone: "open" | "win" | "loss"; title: string; detail: string };

const short = (m: string) => (m === "XAUUSD" ? "GOLD" : m === "BTCUSD" ? "BITCOIN" : m.replace("USD", ""));
const keyOf = (m: string, o: LiveOrder) => `${m}|${o.direction}|${o.entry}`;

/** Pops up when a trade opens (fills) or a result comes in, comparing each update with the last. */
export function TradePops({ board }: { board: LiveBoard | null }) {
  const [pops, setPops] = useState<Pop[]>([]);
  const prev = useRef<{ open: Set<string>; recent: string | null } | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    if (!board) return;
    const open = new Set<string>();
    const fresh: Pop[] = [];
    for (const m of board.markets)
      for (const o of m.orders)
        if (o.status === "open") {
          const k = keyOf(m.code, o);
          open.add(k);
          if (prev.current && !prev.current.open.has(k))
            fresh.push({
              id: ++seq.current,
              tone: "open",
              title: `${o.direction === "BUY" ? "🟢 BUY" : "🔴 SELL"} ${short(m.code)} OPENED`,
              detail: `@ ${o.entry.toFixed(m.decimals)}${o.tp != null ? ` · TP ${o.tp.toFixed(m.decimals)}` : ""}${o.stop != null ? ` · SL ${o.stop.toFixed(m.decimals)}` : ""}`,
            });
        }
    const top = board.recent[0];
    const topKey = top ? `${top.at}|${top.market}` : null;
    if (prev.current && top && topKey !== prev.current.recent)
      fresh.push({
        id: ++seq.current,
        tone: top.pct >= 0 ? "win" : "loss",
        title: top.pct >= 0 ? `✅ ${short(top.market)} CLOSED IN PROFIT` : `${short(top.market)} CLOSED`,
        detail: `${top.direction} · ${signedPct(top.pct)} of the account`,
      });
    prev.current = { open, recent: topKey };
    if (fresh.length) setPops((p) => [...p, ...fresh].slice(-3));
  }, [board]);
  useEffect(() => {
    if (!pops.length) return;
    const t = setTimeout(() => setPops((p) => p.slice(1)), 7000);
    return () => clearTimeout(t);
  }, [pops]);
  return (
    <div className="pointer-events-none absolute left-1/2 top-36 z-20 flex -translate-x-1/2 flex-col items-center gap-3">
      {pops.map((p) => (
        <div
          key={p.id}
          className={cn(
            "og-pop rounded-2xl border-2 px-8 py-4 text-center shadow-2xl backdrop-blur",
            p.tone === "open" && "border-amber-300 bg-black/85",
            p.tone === "win" && "border-emerald-400 bg-emerald-950/90",
            p.tone === "loss" && "border-rose-400 bg-rose-950/90",
          )}
        >
          <div className="font-display text-4xl font-black uppercase italic">{p.title}</div>
          <div className="mt-1 font-mono text-xl font-bold text-foreground/85">{p.detail}</div>
        </div>
      ))}
    </div>
  );
}

/** The bottom ticker: calls to action and the latest results, scrolling. */
export function Ticker({ board }: { board: LiveBoard | null }) {
  const tg = board?.telegram.name ?? "@ogbotsignalz";
  const items = [
    `📲 FREE GOLD & BITCOIN SIGNALS ON TELEGRAM: ${tg}`,
    "🤖 OG COPY TRADE B0T COPIES EVERY SIGNAL TO YOUR MT5",
    "🎯 EVERY ENTRY, STOP AND TAKE PROFIT SHOWN LIVE",
    ...(board?.recent ?? []).slice(0, 5).map((r) => `${short(r.market)} ${r.direction} ${signedPct(r.pct)}`),
    "🌐 SIGNALS.OGBOT.CO.UK",
    "⚠️ TRADING IS RISKY: ONLY TRADE WHAT YOU CAN AFFORD TO LOSE",
  ];
  const line = items.join("   ✦   ");
  return (
    <div className="relative h-12 overflow-hidden rounded-xl border border-primary/30 bg-black/70">
      <div className="og-ticker flex w-max whitespace-nowrap py-2.5 font-display text-2xl font-black uppercase tracking-wide">
        <span className="px-6 text-foreground">{line}</span>
        <span className="px-6 text-foreground" aria-hidden>
          {line}
        </span>
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-black to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-black to-transparent" />
    </div>
  );
}

/** The trading sessions open now (UTC hours), like the badges on trading streams. */
export function Sessions({ now }: { now: Date }) {
  const h = now.getUTCHours() + now.getUTCMinutes() / 60;
  const day = now.getUTCDay();
  const weekday = day >= 1 && day <= 5;
  const list = [
    { name: "SYDNEY", open: h >= 21 || h < 6 },
    { name: "TOKYO", open: h >= 0 && h < 9 },
    { name: "LONDON", open: h >= 7 && h < 16 },
    { name: "NEW YORK", open: h >= 12 && h < 21 },
  ];
  return (
    <div className="flex items-center gap-1.5">
      {list.map((s) => {
        const on = weekday && s.open;
        return (
          <span
            key={s.name}
            className={cn(
              "rounded-md border px-2 py-0.5 text-xs font-black tracking-widest",
              on ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300" : "border-white/10 text-muted-foreground/60",
            )}
          >
            {on ? "● " : ""}
            {s.name}
          </span>
        );
      })}
      <span className="ml-1 rounded-md border border-amber-300/50 bg-amber-400/10 px-2 py-0.5 text-xs font-black tracking-widest text-amber-200">
        ● CRYPTO 24/7
      </span>
    </div>
  );
}

/** Minutes and seconds until the bot's next-signal estimate. */
/** "4:05" under an hour, "3h 40m" past it (it read "219:53", found 2026-12-20). Pure. */
export function countdownText(left: number): string {
  if (!(left > 0)) return "any moment";
  if (left >= 3600) return `${Math.floor(left / 3600)}h ${String(Math.floor((left % 3600) / 60)).padStart(2, "0")}m`;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

export function Countdown({ at, now }: { at: string | null | undefined; now: Date }) {
  if (!at) return null;
  const left = Math.max(0, Math.round((Date.parse(at) - now.getTime()) / 1000));
  return <span className="font-mono tabular-nums">{countdownText(left)}</span>;
}

/** A green or red pulse when the price ticks up or down. Returns the class to put on the price box. */
export function usePriceFlash(price: number | null): string {
  const last = useRef<number | null>(null);
  const [cls, setCls] = useState("");
  useEffect(() => {
    if (price == null) return;
    const p = last.current;
    last.current = price;
    if (p == null || p === price) return;
    setCls(price > p ? "og-flash-up" : "og-flash-down");
    const t = setTimeout(() => setCls(""), 950);
    return () => clearTimeout(t);
  }, [price]);
  return cls;
}
