import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Send, Timer, TrendingDown, TrendingUp, Minus } from "lucide-react";
import ogStreamzLogo from "@/assets/og-streamz-presentz-288.webp";
import signalsLogo from "@/assets/og-signals-480.webp";
import wannabLogo from "@/assets/wannab-traderz-256.webp";
import mascot from "@/assets/ogbot-384.webp";
import { LiveChart } from "@/components/live/LiveChart";
import { SPIN_CSS, SpinLogo } from "@/components/live/SpinLogo";
import { Countdown, EXTRAS_CSS, Sessions, Ticker, TradePops, usePriceFlash } from "@/components/live/LiveExtras";
import { signedPct, type LiveBoard, type LiveMarket } from "@/lib/live-board";
import { cn } from "@/lib/utils";

/**
 * The live stream page (the Boss, 2026-12-09): gold and Bitcoin with every entry, the bot's bias, the account's
 * figures in % and the Telegram channel, laid out at 1920×1080 and scaled to the window, so YouTube (OBS or a
 * cloud streamer) can show it as it is. Public and read-only. ?lite=1 stops the animations.
 */
export const Route = createFileRoute("/live")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "OG B0T LIVE | Gold & Bitcoin signals live" },
      {
        name: "description",
        content: "OG B0T trading live: gold and Bitcoin charts with every entry, the market bias and the results.",
      },
    ],
  }),
  component: LivePage,
});

const POLL_MS = 5_000;

function useBoard(): LiveBoard | null {
  const [board, setBoard] = useState<LiveBoard | null>(null);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      // Hidden tab: don't fetch (saves power when nobody is looking at it).
      if (!document.hidden) {
        try {
          const r = await fetch("/api/public/live-board", { cache: "no-store" });
          if (r.ok) {
            const b = (await r.json()) as LiveBoard;
            if (!stop && Array.isArray(b.markets)) setBoard(b);
          }
        } catch {
          // Offline for a moment: keep the last picture and try again.
        }
      }
      if (!stop) timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, []);
  return board;
}

/** Scale the 1920×1080 stage to fit the window. */
function useStageScale(): number {
  const [s, setS] = useState(1);
  useEffect(() => {
    const fit = () => setS(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return s;
}

function useClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function LivePage() {
  const board = useBoard();
  const scale = useStageScale();
  const now = useClock();
  const lite = useMemo(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("lite") === "1",
    [],
  );
  const uk = now.toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });

  return (
    <div className={cn("fixed inset-0 overflow-hidden bg-black text-foreground", lite && "og-live-lite")}>
      <style>{SPIN_CSS + EXTRAS_CSS}</style>
      <div
        className="absolute left-1/2 top-1/2 origin-center"
        style={{ width: 1920, height: 1080, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {/* The site's look: dark with the red and gold glow. */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(1200px 600px at 10% -10%, rgba(225,29,72,0.28), transparent 60%), radial-gradient(1000px 600px at 110% 110%, rgba(250,204,21,0.18), transparent 60%), linear-gradient(180deg, #07070c 0%, #0b0b14 100%)",
          }}
        />
        <TradePops board={board} />
        <div className="relative flex h-full flex-col gap-4 p-7">
          <Header uk={uk} now={now} />
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-5">
            {(board?.markets ?? []).map((m) => (
              <MarketPanel key={m.code} m={m} />
            ))}
            {!board && (
              <div className="col-span-2 grid place-items-center text-2xl text-muted-foreground">
                Loading the live board…
              </div>
            )}
          </div>
          <Footer board={board} now={now} />
          <Ticker board={board} />
        </div>
      </div>
    </div>
  );
}

function Header({ uk, now }: { uk: string; now: Date }) {
  return (
    <header className="flex items-center justify-between gap-6">
      <div className="flex items-center gap-5">
        <SpinLogo src={ogStreamzLogo} alt="OG-STREAMZ PRESENTZ" size={104} seconds={10} />
        <div>
          <div className="text-sm font-black uppercase tracking-[0.4em] text-coin">OG-STREAMZ PRESENTZ</div>
          <h1 className="font-display text-6xl font-black uppercase italic leading-none tracking-tight">
            OG B0T <span className="text-coin">LIVE</span>
          </h1>
          <div className="mt-1 text-lg font-bold text-foreground/80">
            Wanna'B Traderz · Gold & Bitcoin, every entry live · OG COPY TRADE B0T
          </div>
          <div className="mt-2">
            <Sessions now={now} />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-6">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-xl font-black uppercase tracking-widest text-primary-foreground shadow-[0_0_30px_rgba(225,29,72,0.6)]">
          <span className="h-3 w-3 animate-pulse rounded-full bg-primary-foreground" /> Live
        </span>
        <div className="text-right">
          <div className="font-display text-5xl font-black tabular-nums">{uk}</div>
          <div className="text-sm font-bold uppercase tracking-widest text-muted-foreground">UK time</div>
        </div>
        <SpinLogo src={signalsLogo} alt="OG SIGNALS" size={104} seconds={12} glow="rgba(16,185,129,0.5)" />
        <SpinLogo src={wannabLogo} alt="Wanna'B Traderz, powered by OG B0T" size={120} seconds={8} glow="rgba(225,29,72,0.55)" />
      </div>
    </header>
  );
}

function BiasChip({ m }: { m: LiveMarket }) {
  const b = m.bias;
  if (!b) return <span className="text-lg text-muted-foreground">Bias: reading…</span>;
  const tone =
    b.side === "Bullish"
      ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300"
      : b.side === "Bearish"
        ? "border-rose-400/60 bg-rose-500/15 text-rose-300"
        : "border-amber-400/60 bg-amber-500/15 text-amber-200";
  const Icon = b.side === "Bullish" ? TrendingUp : b.side === "Bearish" ? TrendingDown : Minus;
  return (
    <div className="flex items-center gap-3">
      <span className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xl font-black uppercase", tone)}>
        <Icon className="h-5 w-5" /> {b.side} · {b.confidencePct}%
      </span>
      <span className="max-w-[420px] truncate text-base font-semibold text-foreground/75">{b.note}</span>
    </div>
  );
}

/** MT5's one-click price box: big last digits, like the terminal's SELL / BUY panel. */
function PriceBox({
  side,
  value,
  decimals,
}: {
  side: "SELL" | "BUY";
  value: number | null;
  decimals: number;
}) {
  const flash = usePriceFlash(value);
  const text = value != null ? value.toFixed(decimals) : "—";
  const head = text.slice(0, -3);
  const tail = text.slice(-3);
  return (
    <div
      className={cn(
        "min-w-[190px] rounded-md px-3 py-1.5 font-mono leading-none text-white",
        flash,
        side === "SELL" ? "bg-rose-600" : "bg-emerald-600",
      )}
    >
      <div className="text-xs font-black tracking-widest opacity-90">{side}</div>
      <div className="mt-1 text-right tabular-nums">
        <span className="text-2xl font-bold">{head}</span>
        <span className="text-4xl font-black">{tail}</span>
      </div>
    </div>
  );
}

function MarketPanel({ m }: { m: LiveMarket }) {
  const open = m.orders.filter((o) => o.status === "open").length;
  const waiting = m.orders.length - open;
  const up = (m.changePct ?? 0) >= 0;
  const ask = m.price != null && m.spread ? m.price + m.spread : null;
  return (
    <section className="relative flex min-h-0 flex-col overflow-hidden rounded-3xl border border-primary/30 bg-card/80 shadow-card backdrop-blur">
      {/* The site's header for the market... */}
      <div className="flex items-center justify-between gap-4 px-5 pt-4">
        <div>
          <div className="text-sm font-black uppercase tracking-[0.3em] text-muted-foreground">
            {m.pair} · M1 · Vantage
          </div>
          <div className="font-display text-5xl font-black uppercase italic leading-none">{m.label}</div>
          <div className={cn("mt-1 text-lg font-black tabular-nums", up ? "text-emerald-400" : "text-rose-400")}>
            {signedPct(m.changePct)} <span className="text-sm font-bold text-muted-foreground">last 2h</span>
          </div>
        </div>
        {/* ...and MT5's SELL / BUY boxes with the spread between them. */}
        <div className="flex items-stretch gap-1.5">
          <PriceBox side="SELL" value={m.price} decimals={m.decimals} />
          <div className="grid min-w-[64px] place-items-center rounded-md bg-black/70 px-2 font-mono text-sm font-bold text-slate-300">
            {m.spread != null ? m.spread.toFixed(m.decimals) : "—"}
          </div>
          <PriceBox side="BUY" value={ask} decimals={m.decimals} />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 px-5">
        <BiasChip m={m} />
        <div className="text-lg font-bold text-foreground/80">
          <span className="text-emerald-300">{open} open</span> ·{" "}
          <span className="text-amber-200">{waiting} waiting</span>
        </div>
      </div>
      <div className="mx-3 mb-3 mt-3 min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-700/70 bg-black">
        <LiveChart
          symbol={m.code}
          candles={m.candles}
          orders={m.orders}
          decimals={m.decimals}
          price={m.price}
          spread={m.spread}
        />
      </div>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "emerald" | "rose" | "amber" }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-background/50 px-5 py-3">
      <div className="text-xs font-black uppercase tracking-[0.25em] text-muted-foreground">{label}</div>
      <div
        className={cn(
          "whitespace-nowrap font-display text-3xl font-black tabular-nums",
          tone === "emerald" ? "text-emerald-400" : tone === "rose" ? "text-rose-400" : tone === "amber" ? "text-amber-300" : "text-foreground",
        )}
      >
        {value}
      </div>
    </div>
  );
}

const toneOf = (n: number | null | undefined) => (n == null ? undefined : n >= 0 ? "emerald" : "rose");

function Footer({ board, now }: { board: LiveBoard | null; now: Date }) {
  const a = board?.account;
  const next = board?.nextSignalAt
    ? new Date(board.nextSignalAt).toLocaleTimeString("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  return (
    <footer className="grid grid-cols-[1.25fr_1fr_0.95fr] gap-5">
      <div className="rounded-3xl border border-primary/30 bg-card/80 p-4 shadow-card">
        <div className="mb-2 flex items-center gap-3">
          <img src={mascot} alt="" className="h-8 w-8" />
          <span className="text-sm font-black uppercase tracking-[0.3em] text-foreground/80">Account</span>
          <span className="text-xs font-semibold text-muted-foreground">(shown in %)</span>
        </div>
        <div className="grid grid-cols-4 gap-3">
          <Stat
            label="Profit factor 7d"
            value={a?.profitFactor != null ? a.profitFactor.toFixed(2) : "—"}
            tone={a?.profitFactor == null ? undefined : a.profitFactor >= 1 ? "emerald" : "rose"}
          />
          <Stat label="Today" value={signedPct(a?.todayPct)} tone={toneOf(a?.todayPct)} />
          <Stat
            label="Win rate 7d"
            value={a?.winRatePct != null ? `${Math.round(a.winRatePct)}%` : "—"}
            tone="amber"
          />
          <Stat label="Open / waiting" value={a ? `${a.open} / ${a.pending}` : "—"} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col rounded-3xl border border-primary/30 bg-card/80 p-4 shadow-card">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-black uppercase tracking-[0.3em] text-foreground/80">Latest results</span>
          {next && (
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-200">
              <Timer className="h-4 w-4" /> Next signal in <Countdown at={board?.nextSignalAt} now={now} /> (~{next})
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(board?.recent ?? []).slice(0, 6).map((r, i) => (
            <div
              key={`${r.at}-${i}`}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-background/40 px-3 py-1.5"
            >
              <span className="truncate text-base font-bold">
                {r.market.replace("USD", "")} {r.direction === "BUY" ? "▲" : "▼"}
              </span>
              <span className={cn("text-lg font-black tabular-nums", r.pct >= 0 ? "text-emerald-400" : "text-rose-400")}>
                {signedPct(r.pct)}
              </span>
            </div>
          ))}
          {board && !board.recent.length && (
            <div className="col-span-2 text-base text-muted-foreground">No closed trades in the last 7 days.</div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-4 rounded-3xl border border-emerald-400/50 bg-card/80 p-4 shadow-[0_10px_40px_-20px_rgba(16,185,129,0.7)]">
        <div className="rounded-2xl bg-white p-2">
          <QRCodeSVG value={board?.telegram.url ?? "https://t.me/ogbotsignalz"} size={128} />
        </div>
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 text-sm font-black uppercase tracking-[0.25em] text-emerald-300">
            <Send className="h-4 w-4" /> Free signals on Telegram
          </div>
          <div className="mt-1 font-display text-3xl font-black leading-tight">Join the channel</div>
          <div className="truncate text-xl font-black text-coin">{board?.telegram.name ?? "@ogbotsignalz"}</div>
          <div className="mt-1 text-sm font-semibold text-foreground/70">Scan the code · signals.ogbot.co.uk</div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Trading is risky and you can lose money. Not financial advice.
          </div>
        </div>
      </div>
    </footer>
  );
}
