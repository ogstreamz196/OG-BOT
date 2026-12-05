// OG Signals' own graphics, drawn in code (the Boss, 2026-12-04: "the best graphics"): a live-looking chart
// backdrop, a win-rate ring and a stop-to-target ladder. SVG only: sharp at every size, light to load, and
// in the app's own colours (emerald for buys and wins, rose for sells and losses, amber for warnings).
import { useId, useMemo } from "react";
import { cn } from "@/lib/utils";

/** A seeded random number generator, so the chart looks the same on every load (no layout jumps). */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Candle = { o: number; c: number; h: number; l: number };

/** A trending run of candles with pullbacks, scaled to 0..1. Pure. */
export function makeCandles(n: number, seed = 7, trend = 0.012): Candle[] {
  const rnd = seeded(seed);
  const out: Candle[] = [];
  let p = 0.5;
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 4.5) * 0.018;
    const step = trend + wave + (rnd() - 0.5) * 0.06;
    const o = p;
    const c = p + step;
    const h = Math.max(o, c) + rnd() * 0.025;
    const l = Math.min(o, c) - rnd() * 0.025;
    out.push({ o, c, h, l });
    p = c;
  }
  const lo = Math.min(...out.map((k) => k.l));
  const hi = Math.max(...out.map((k) => k.h));
  const span = hi - lo || 1;
  return out.map((k) => ({
    o: (k.o - lo) / span,
    c: (k.c - lo) / span,
    h: (k.h - lo) / span,
    l: (k.l - lo) / span,
  }));
}

/**
 * The backdrop: a grid, candles rising left to right, a glowing trend line through the closes, and a
 * pulse on the last price. Decorative (aria-hidden); sits behind a page's title.
 */
export function ChartArt({
  className,
  candles = 34,
  seed = 7,
  tone = "emerald",
}: {
  className?: string;
  candles?: number;
  seed?: number;
  tone?: "emerald" | "rose";
}) {
  const id = useId().replace(/:/g, "");
  const ks = useMemo(() => makeCandles(candles, seed), [candles, seed]);
  const W = 600;
  const H = 240;
  const pad = 16;
  const cw = (W - pad * 2) / ks.length;
  const y = (v: number) => H - pad - v * (H - pad * 2);
  const line = ks
    .map((k, i) => `${i ? "L" : "M"}${(pad + i * cw + cw / 2).toFixed(1)},${y(k.c).toFixed(1)}`)
    .join(" ");
  const last = ks[ks.length - 1];
  const lx = pad + (ks.length - 1) * cw + cw / 2;
  const main = tone === "emerald" ? "#10b981" : "#f43f5e";
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none select-none", className)}
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={main} stopOpacity="0.35" />
          <stop offset="100%" stopColor={main} stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <pattern id={`${id}-grid`} width="30" height="30" patternUnits="userSpaceOnUse">
          <path d="M30 0H0V30" fill="none" stroke="currentColor" strokeOpacity="0.08" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}-grid)`} />
      <path d={`${line} L${lx},${H} L${pad + cw / 2},${H} Z`} fill={`url(#${id}-fill)`} />
      {ks.map((k, i) => {
        const x = pad + i * cw + cw / 2;
        const up = k.c >= k.o;
        const col = up ? "#10b981" : "#f43f5e";
        return (
          <g key={i} opacity={0.35 + (i / ks.length) * 0.55}>
            <line x1={x} x2={x} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth="1.2" />
            <rect
              x={x - cw * 0.3}
              width={cw * 0.6}
              y={y(Math.max(k.o, k.c))}
              height={Math.max(1.5, Math.abs(y(k.o) - y(k.c)))}
              rx="1"
              fill={col}
            />
          </g>
        );
      })}
      <path
        d={line}
        fill="none"
        stroke={main}
        strokeWidth="2.5"
        strokeLinecap="round"
        filter={`url(#${id}-glow)`}
        className="og-draw"
      />
      <line
        x1={pad}
        x2={W - pad}
        y1={y(last.c)}
        y2={y(last.c)}
        stroke={main}
        strokeOpacity="0.5"
        strokeDasharray="4 5"
      />
      <circle cx={lx} cy={y(last.c)} r="4.5" fill={main} />
      <circle cx={lx} cy={y(last.c)} r="4.5" fill={main} className="og-ping" />
    </svg>
  );
}

/** A ring that fills to a percentage: the win rate, a confidence, days left. */
export function RingGauge({
  value,
  size = 112,
  stroke = 10,
  label,
  sub,
  tone = "emerald",
}: {
  /** 0 to 100, or null for "no figure yet". */
  value: number | null;
  size?: number;
  stroke?: number;
  label?: string;
  sub?: string;
  tone?: "emerald" | "amber" | "rose";
}) {
  const id = useId().replace(/:/g, "");
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.min(100, Math.max(0, value));
  const col = {
    emerald: ["#34d399", "#059669"],
    amber: ["#fcd34d", "#d97706"],
    rose: ["#fb7185", "#e11d48"],
  }[tone];
  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={`${id}-g`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor={col[0]} />
            <stop offset="100%" stopColor={col[1]} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.12"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id}-g)`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center leading-none">
        <div>
          <div
            className={cn(
              "font-display font-black tabular-nums",
              size < 70 ? "text-[0.7rem]" : "text-2xl",
            )}
          >
            {value == null ? "—" : `${Math.round(v)}%`}
          </div>
          {label && (
            <div className="mt-1 text-[0.6rem] font-bold uppercase tracking-widest text-muted-foreground">
              {label}
            </div>
          )}
          {sub && <div className="mt-0.5 text-[0.6rem] text-muted-foreground">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

/**
 * The trade on one line: stop on the left, entry, then the targets, with the live price riding along it.
 * Works for buys and sells (a sell's stop is above, so the line is read the same way: risk to reward).
 */
export function LevelLadder({
  direction,
  entry,
  stop,
  targets,
  price,
  fmt,
}: {
  direction: "BUY" | "SELL";
  entry: number;
  stop: number;
  targets: number[];
  price: number;
  fmt: (n: number) => string;
}) {
  const buy = direction === "BUY";
  const far = targets[targets.length - 1] ?? entry;
  // Position along the line: 0 = stop, 1 = the last target, in the trade's own direction.
  const pos = (v: number) => {
    const span = far - stop;
    return span ? Math.min(1, Math.max(0, (v - stop) / span)) : 0.5;
  };
  const e = pos(entry);
  const p = pos(price);
  const inProfit = buy ? price > entry : price < entry;
  return (
    <div className="mt-4">
      <div className="relative h-9">
        {/* risk zone, then reward zone */}
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-muted">
          <div
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-500/80 to-rose-500/20"
            style={{ width: `${e * 100}%` }}
          />
          <div
            className="absolute inset-y-0 right-0 bg-gradient-to-r from-emerald-500/20 to-emerald-500/80"
            style={{ left: `${e * 100}%` }}
          />
        </div>
        {/* stop, entry and target ticks */}
        {[stop, entry, ...targets].map((v, i) => (
          <span
            key={i}
            className={cn(
              "absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
              i === 0 ? "bg-rose-400" : i === 1 ? "bg-foreground" : "bg-emerald-300",
            )}
            style={{ left: `${pos(v) * 100}%` }}
          />
        ))}
        {/* the live price */}
        <span
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-700"
          style={{ left: `${p * 100}%` }}
        >
          <span
            className={cn(
              "block h-4 w-4 rounded-full border-2 border-background shadow-lg",
              inProfit ? "bg-emerald-400 shadow-emerald-500/50" : "bg-rose-400 shadow-rose-500/50",
            )}
          />
        </span>
      </div>
      <div className="relative mt-1 h-4 text-[0.6rem] font-bold uppercase text-muted-foreground">
        <span className="absolute left-0">SL {fmt(stop)}</span>
        <span
          className="absolute -translate-x-1/2"
          style={{ left: `${Math.min(80, Math.max(20, e * 100))}%` }}
        >
          Entry
        </span>
        <span className="absolute right-0">
          TP{targets.length} {fmt(far)}
        </span>
      </div>
    </div>
  );
}

/** A small line for tiles: real figures when `values` is given (a running total), else seeded decoration. */
export function Sparkline({
  seed = 3,
  className,
  tone = "emerald",
  values,
}: {
  seed?: number;
  className?: string;
  tone?: "emerald" | "rose" | "amber";
  values?: number[];
}) {
  const ks = useMemo(() => makeCandles(18, seed, tone === "rose" ? -0.012 : 0.012), [seed, tone]);
  const col = { emerald: "#10b981", rose: "#f43f5e", amber: "#f59e0b" }[tone];
  const d = useMemo(() => {
    if (values && values.length) {
      // Starts from nothing, so the first trade's move shows.
      const pts = [0, ...values];
      const lo = Math.min(...pts);
      const hi = Math.max(...pts);
      const span = hi - lo || 1;
      return pts
        .map((v, i) => `${i ? "L" : "M"}${(i / (pts.length - 1)) * 100},${30 - ((v - lo) / span) * 28}`)
        .join(" ");
    }
    return ks
      .map((k, i) => `${i ? "L" : "M"}${(i / (ks.length - 1)) * 100},${30 - k.c * 26}`)
      .join(" ");
  }, [values, ks]);
  return (
    <svg aria-hidden viewBox="0 0 100 32" preserveAspectRatio="none" className={className}>
      <path d={d} fill="none" stroke={col} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
