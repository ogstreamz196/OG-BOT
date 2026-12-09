// One market's 1-minute candles with the account's entries drawn on it (the live stream page). Plain SVG: no
// chart library to load, and it only redraws when new data comes in, so a stream left open uses very little.
import { useMemo } from "react";
import type { LiveCandle, LiveOrder } from "@/lib/live-board";

const W = 900;
const H = 420;
const PAD_R = 92; // room for the price labels on the right
const PAD_Y = 14;

type Line = { y: number; label: string; color: string; dash?: string; strong?: boolean };

export function LiveChart({
  candles,
  orders,
  decimals,
  price,
}: {
  candles: LiveCandle[];
  orders: LiveOrder[];
  decimals: number;
  price: number | null;
}) {
  const view = useMemo(() => {
    if (!candles.length) return null;
    const lo0 = Math.min(...candles.map((c) => c.l));
    const hi0 = Math.max(...candles.map((c) => c.h));
    const span0 = Math.max(hi0 - lo0, hi0 * 0.0005);
    // Levels close to the chart widen it to fit; far ones are pinned to the edge with an arrow instead.
    const near = (v: number | null) => v != null && v > lo0 - span0 * 0.6 && v < hi0 + span0 * 0.6;
    const levels = orders.flatMap((o) => [o.entry, o.stop, o.tp]).filter(near) as number[];
    const lo = Math.min(lo0, ...levels);
    const hi = Math.max(hi0, ...levels);
    const pad = (hi - lo) * 0.06;
    return { lo: lo - pad, hi: hi + pad };
  }, [candles, orders]);

  if (!view) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        Waiting for prices…
      </div>
    );
  }

  const plotW = W - PAD_R;
  const y = (v: number) => PAD_Y + ((view.hi - v) / (view.hi - view.lo)) * (H - PAD_Y * 2);
  const clampY = (v: number) => Math.min(H - PAD_Y, Math.max(PAD_Y, y(v)));
  const step = plotW / Math.max(candles.length, 1);
  const body = Math.max(1.5, step * 0.62);
  const fmt = (v: number) => v.toFixed(decimals);

  const lines: Line[] = [];
  for (const o of orders) {
    const buy = o.direction === "BUY";
    const tag = `${o.flood ? "FLOOD " : ""}${o.direction}${o.status === "pending" ? " LIMIT" : ""}`;
    lines.push({
      y: clampY(o.entry),
      label: `${tag} ${fmt(o.entry)}`,
      color: o.status === "pending" ? "#fbbf24" : buy ? "#34d399" : "#fb7185",
      dash: o.status === "pending" ? "6 5" : undefined,
      strong: o.status === "open",
    });
    if (o.tp != null) lines.push({ y: clampY(o.tp), label: `TP ${fmt(o.tp)}`, color: "#34d399", dash: "2 6" });
    if (o.stop != null) lines.push({ y: clampY(o.stop), label: `SL ${fmt(o.stop)}`, color: "#fb7185", dash: "2 6" });
  }
  // Grid: five price levels.
  const grid = Array.from({ length: 5 }, (_, i) => view.lo + ((i + 0.5) / 5) * (view.hi - view.lo));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="none" role="img">
      {grid.map((g) => (
        <g key={g}>
          <line x1={0} x2={plotW} y1={y(g)} y2={y(g)} stroke="rgba(255,255,255,0.06)" />
          <text x={W - 6} y={y(g) + 4} textAnchor="end" fontSize="13" fill="rgba(255,255,255,0.45)">
            {fmt(g)}
          </text>
        </g>
      ))}
      {candles.map((c, i) => {
        const x = i * step + step / 2;
        const up = c.c >= c.o;
        const col = up ? "#34d399" : "#fb7185";
        const top = y(Math.max(c.o, c.c));
        const h = Math.max(1, Math.abs(y(c.o) - y(c.c)));
        return (
          <g key={c.t}>
            <line x1={x} x2={x} y1={y(c.h)} y2={y(c.l)} stroke={col} strokeWidth={1.2} />
            <rect x={x - body / 2} y={top} width={body} height={h} fill={col} rx={0.8} />
          </g>
        );
      })}
      {lines.map((l, i) => (
        <g key={`${l.label}-${i}`}>
          <line
            x1={0}
            x2={plotW}
            y1={l.y}
            y2={l.y}
            stroke={l.color}
            strokeWidth={l.strong ? 2.2 : 1.4}
            strokeDasharray={l.dash}
          />
          <text x={8} y={l.y - 5} fontSize="13" fontWeight={800} fill={l.color}>
            {l.label}
          </text>
        </g>
      ))}
      {price != null && (
        <g>
          <line
            x1={0}
            x2={plotW}
            y1={clampY(price)}
            y2={clampY(price)}
            stroke="rgba(255,255,255,0.55)"
            strokeDasharray="1 4"
          />
          <rect x={plotW + 2} y={clampY(price) - 12} width={PAD_R - 4} height={24} rx={6} fill="#facc15" />
          <text
            x={plotW + PAD_R / 2}
            y={clampY(price) + 5}
            textAnchor="middle"
            fontSize="14"
            fontWeight={900}
            fill="#111"
          >
            {fmt(price)}
          </text>
        </g>
      )}
    </svg>
  );
}
