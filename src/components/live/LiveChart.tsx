// One market's 1-minute chart in MetaTrader 5's dark look (the Boss, 2026-12-09: "look like its meta trader 5
// theme and my theme mixed"): black chart, dotted grid, the symbol and OHLC top left, prices and times on the
// axes, the bid and ask lines, and every trade drawn the MT5 way (entry dashed, SL and TP solid, a price tag on
// the right axis). Plain SVG: nothing to load, and it only redraws when new data comes in.
import { useMemo } from "react";
import type { LiveCandle, LiveOrder } from "@/lib/live-board";

const W = 900;
const H = 440;
const PAD_R = 96; // the price axis
const PAD_T = 30; // the symbol and OHLC line
const PAD_B = 26; // the time axis
const UP = "#22c55e";
const DOWN = "#ef4444";
const GRID = "rgba(148,163,184,0.16)";
const AXIS = "rgba(203,213,225,0.7)";
/** Waiting limits drawn above and below the price; more are counted, not drawn. */
const MAX_LIMITS = 2;

type Tag = { y: number; label: string; price: string; color: string; dash?: string; width: number };

/** Spread labels that would overlap apart, keeping their order. Pure. */
function spreadOut(ys: number[], gap: number, lo: number, hi: number): number[] {
  const idx = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(ys.length);
  let last = -Infinity;
  for (const [y, i] of idx) {
    const v = Math.max(y, last + gap);
    out[i] = v;
    last = v;
  }
  // Pushed off the bottom: slide the whole stack back up.
  const over = Math.max(...out) - hi;
  return over > 0 ? out.map((v) => Math.max(lo, v - over)) : out;
}

export function LiveChart({
  symbol,
  candles,
  orders,
  decimals,
  price,
  spread,
}: {
  symbol: string;
  candles: LiveCandle[];
  orders: LiveOrder[];
  decimals: number;
  price: number | null;
  spread: number | null;
}) {
  const view = useMemo(() => {
    if (!candles.length) return null;
    const lo0 = Math.min(...candles.map((c) => c.l));
    const hi0 = Math.max(...candles.map((c) => c.h));
    const span0 = Math.max(hi0 - lo0, hi0 * 0.0005);
    // Levels near the chart widen it to fit; far ones are pinned to the edge.
    const near = (v: number | null) => v != null && v > lo0 - span0 * 0.6 && v < hi0 + span0 * 0.6;
    const levels = orders.flatMap((o) => [o.entry, o.stop, o.tp]).filter(near) as number[];
    const lo = Math.min(lo0, ...levels);
    const hi = Math.max(hi0, ...levels, price != null && spread ? price + spread : hi0);
    const pad = (hi - lo) * 0.06;
    return { lo: lo - pad, hi: hi + pad };
  }, [candles, orders, price, spread]);

  if (!view) {
    return (
      <div className="grid h-full place-items-center bg-black font-mono text-sm text-slate-400">
        Waiting for prices…
      </div>
    );
  }

  const plotW = W - PAD_R;
  const top = PAD_T;
  const bottom = H - PAD_B;
  const y = (v: number) => top + ((view.hi - v) / (view.hi - view.lo)) * (bottom - top);
  const clampY = (v: number) => Math.min(bottom, Math.max(top, y(v)));
  const step = plotW / Math.max(candles.length, 1);
  const body = Math.max(1.5, step * 0.6);
  const fmt = (v: number) => v.toFixed(decimals);
  const last = candles[candles.length - 1];

  // Keep it readable on a stream: every open trade with its SL and TP, and only the nearest waiting limits
  // (MAX_LIMITS above and below the price, entry only); the rest are counted in a note.
  const ref = price ?? last?.c ?? 0;
  const pend = orders.filter((o) => o.status === "pending");
  const nearest = (side: 1 | -1) =>
    pend
      .filter((o) => (o.entry - ref) * side >= 0)
      .sort((a, b) => Math.abs(a.entry - ref) - Math.abs(b.entry - ref))
      .slice(0, MAX_LIMITS);
  const shown = [...orders.filter((o) => o.status === "open"), ...nearest(1), ...nearest(-1)];
  const hidden = orders.length - shown.length;
  // MT5's order lines: entry dashed (green buy, red sell, amber waiting limit), SL red, TP green.
  const tags: Tag[] = [];
  for (const o of shown) {
    const buy = o.direction === "BUY";
    const kind = `${o.flood ? "FLOOD " : ""}${o.direction}${o.status === "pending" ? " LIMIT" : ""}`;
    tags.push({
      y: clampY(o.entry),
      label: kind,
      price: fmt(o.entry),
      color: o.status === "pending" ? "#f59e0b" : buy ? UP : DOWN,
      dash: "6 4",
      width: o.status === "open" ? 1.8 : 1.3,
    });
    if (o.status !== "open") continue;
    if (o.tp != null) tags.push({ y: clampY(o.tp), label: "TP", price: fmt(o.tp), color: UP, width: 1.3 });
    if (o.stop != null) tags.push({ y: clampY(o.stop), label: "SL", price: fmt(o.stop), color: DOWN, width: 1.3 });
  }
  const bid = price;
  const ask = price != null && spread ? price + spread : null;
  const axisTags: { y: number; text: string; bg: string; fg: string }[] = [
    ...tags.map((t) => ({ y: t.y, text: t.price, bg: t.color, fg: "#000" })),
    ...(ask != null ? [{ y: clampY(ask), text: fmt(ask), bg: "#ef4444", fg: "#fff" }] : []),
    ...(bid != null ? [{ y: clampY(bid), text: fmt(bid), bg: "#facc15", fg: "#000" }] : []),
  ];
  const labelYs = spreadOut(
    tags.map((t) => t.y - 5),
    15,
    top + 12,
    bottom - 4,
  );
  const tagYs = spreadOut(
    axisTags.map((t) => t.y),
    20,
    top + 10,
    bottom - 10,
  );

  // Grid: six price rows, and a time column about every 20 candles.
  const rows = Array.from({ length: 6 }, (_, i) => view.lo + ((i + 0.5) / 6) * (view.hi - view.lo));
  const every = Math.max(1, Math.round(candles.length / 5));
  const cols = candles.map((c, i) => ({ c, i })).filter(({ i }) => i % every === 0 && i > 0);
  const time = (t: number) =>
    new Date(t).toLocaleString("en-GB", {
      timeZone: "Europe/London",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full bg-black" preserveAspectRatio="none" role="img">
      <rect x={0} y={0} width={W} height={H} fill="#000" />
      {rows.map((g) => (
        <g key={`r${g}`}>
          <line x1={0} x2={plotW} y1={y(g)} y2={y(g)} stroke={GRID} strokeDasharray="3 4" />
          <text x={W - 6} y={y(g) + 4} textAnchor="end" fontSize="13" fill={AXIS} fontFamily="ui-monospace, monospace">
            {fmt(g)}
          </text>
        </g>
      ))}
      {cols.map(({ c, i }) => {
        const x = i * step + step / 2;
        return (
          <g key={`c${c.t}`}>
            <line x1={x} x2={x} y1={top} y2={bottom} stroke={GRID} strokeDasharray="3 4" />
            <text x={x} y={H - 8} textAnchor="middle" fontSize="12" fill={AXIS} fontFamily="ui-monospace, monospace">
              {time(c.t)}
            </text>
          </g>
        );
      })}
      <line x1={plotW} x2={plotW} y1={0} y2={H} stroke="rgba(148,163,184,0.35)" />
      <line x1={0} x2={W} y1={bottom} y2={bottom} stroke="rgba(148,163,184,0.35)" />
      {candles.map((c, i) => {
        const x = i * step + step / 2;
        const up = c.c >= c.o;
        const col = up ? UP : DOWN;
        const t = y(Math.max(c.o, c.c));
        const h = Math.max(1, Math.abs(y(c.o) - y(c.c)));
        return (
          <g key={c.t}>
            <line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} stroke={col} strokeWidth={1.1} />
            <rect x={x - body / 2} y={t} width={body} height={h} fill={col} />
          </g>
        );
      })}
      {bid != null && (
        <line x1={0} x2={plotW} y1={clampY(bid)} y2={clampY(bid)} stroke="#facc15" strokeWidth={1} opacity={0.8} />
      )}
      {ask != null && (
        <line x1={0} x2={plotW} y1={clampY(ask)} y2={clampY(ask)} stroke="#ef4444" strokeWidth={1} opacity={0.7} />
      )}
      {tags.map((t, i) => (
        <g key={`t${i}`}>
          <line x1={0} x2={plotW} y1={t.y} y2={t.y} stroke={t.color} strokeWidth={t.width} strokeDasharray={t.dash} />
          <text x={8} y={labelYs[i]} fontSize="13" fontWeight={800} fill={t.color} fontFamily="ui-monospace, monospace">
            {t.label} {t.price}
          </text>
        </g>
      ))}
      {axisTags.map((t, i) => (
        <g key={`a${i}`}>
          <rect x={plotW + 2} y={tagYs[i] - 10} width={PAD_R - 4} height={20} rx={2} fill={t.bg} />
          <text
            x={plotW + PAD_R / 2}
            y={tagYs[i] + 5}
            textAnchor="middle"
            fontSize="13"
            fontWeight={800}
            fill={t.fg}
            fontFamily="ui-monospace, monospace"
          >
            {t.text}
          </text>
        </g>
      ))}
      {hidden > 0 && (
        <text x={8} y={bottom - 8} fontSize="13" fontWeight={700} fill="#f59e0b" fontFamily="ui-monospace, monospace">
          +{hidden} more waiting limit{hidden === 1 ? "" : "s"}
        </text>
      )}
      {/* MT5's top-left line: symbol, timeframe and the last candle's open, high, low and close. */}
      <rect x={0} y={0} width={plotW} height={PAD_T - 4} fill="rgba(0,0,0,0.75)" />
      <text x={8} y={19} fontSize="14" fontFamily="ui-monospace, monospace" fill="#e2e8f0">
        <tspan fontWeight={800}>{symbol},M1</tspan>
        {last && (
          <tspan fill={AXIS}>
            {"  "}O {fmt(last.o)} H {fmt(last.h)} L {fmt(last.l)} C {fmt(last.c)}
          </tspan>
        )}
      </text>
    </svg>
  );
}
