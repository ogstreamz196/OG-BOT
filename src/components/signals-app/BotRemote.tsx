// The bot remote (the Boss, 2026-12-06: "simple and straightforward and easy remote to the bot"): one card
// with everything a member does with their OG SIGNAL BOT. Is it connected, copy on or off with one tap, the
// thing to fix first (with its fix), and their settings. The same card on /signals (compact: settings fold
// away) and at the top of the Bot page. Reads the shared "my-copier" query, so both stay in step with the
// Copy Trader B0T's pinned status in Telegram.
import { daysLeftText } from "@/lib/days-left";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, ChevronDown, Download, Loader2, Send, SlidersHorizontal } from "lucide-react";
import { Panel, PowerOrb } from "@/components/signals-app/ui";
import { BotSettingsChoices } from "@/components/copier/MyBotSettingsPanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getMyCopier, setMyCopierPause } from "@/lib/copier-keys.functions";

/** "5s ago", "3 min ago", "2 h ago". Pure. */
export function agoText(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 172_800) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} days ago`;
}

type Problem = { problem: string; fix: string; tone: "rose" | "amber"; renew?: boolean };

function ProblemRow({
  p,
  onRenew,
  renewing,
}: {
  p: Problem;
  onRenew?: (() => void) | null;
  renewing?: boolean;
}) {
  return (
    <li
      className={cn(
        "rounded-xl border p-3 text-sm",
        p.tone === "rose"
          ? "border-rose-500/40 bg-rose-500/10"
          : "border-amber-500/40 bg-amber-500/10",
      )}
    >
      <p className={cn("font-semibold", p.tone === "rose" ? "text-rose-300" : "text-amber-300")}>
        {p.problem}
      </p>
      <p className="mt-0.5 text-muted-foreground">Fix: {p.fix}</p>
      {p.renew &&
        (onRenew ? (
          <Button size="sm" className="mt-2" disabled={renewing} onClick={onRenew}>
            {renewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Renew
          </Button>
        ) : (
          <Button asChild size="sm" className="mt-2">
            <Link to="/copier">Renew</Link>
          </Button>
        ))}
    </li>
  );
}

export function BotRemote({
  compact = false,
  onRenew,
  renewing,
}: {
  /** On /signals: the first problem only, settings folded away, a link to the Bot page. */
  compact?: boolean;
  /** Starts the pass checkout (Bot page); without it, Renew opens the Bot page. */
  onRenew?: (() => void) | null;
  renewing?: boolean;
}) {
  const load = useServerFn(getMyCopier);
  const pause = useServerFn(setMyCopierPause);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-copier"], queryFn: () => load(), refetchInterval: 15_000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ["my-copier"] });
  const toggle = useMutation({
    mutationFn: (paused: boolean) => pause({ data: { paused } }),
    onSuccess: refresh,
  });
  const [open, setOpen] = useState(!compact);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (q.isLoading)
    return (
      <Panel>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking your bot…
        </p>
      </Panel>
    );
  const c = q.data?.copier ?? null;
  const telegram = q.data?.telegram ?? null;

  if (!c)
    return (
      <Panel>
        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-primary/60 bg-primary/10">
            <Bot className="h-7 w-7 text-coin" />
          </span>
          <div className="flex-1">
            <p className="font-display text-lg font-black uppercase text-foreground">
              {q.data?.boss
                ? "Your bot runs on your master token"
                : "Copy these signals automatically"}
            </p>
            <p className="text-sm text-muted-foreground">
              {q.data?.boss
                ? "Your own controls are in the Control Room."
                : "The OG SIGNAL BOT copies every trade to your MetaTrader 5. Set it up once, then control it from here."}
            </p>
          </div>
          {q.data?.boss ? (
            <Button asChild>
              <Link to="/admin/signals">Control Room</Link>
            </Button>
          ) : (
            compact && (
              <Button asChild>
                <Link to="/copier">
                  <Download className="mr-2 h-4 w-4" /> Get the bot
                </Link>
              </Button>
            )
          )}
        </div>
      </Panel>
    );

  const active = c.state === "active";
  const copyOn = active && !c.paused;
  const problems = (c.problems ?? []).filter((p) => !/turned copy off/.test(p.problem));
  const shown = compact ? problems.slice(0, 1) : problems;
  const status = c.running
    ? { dot: "🟢", text: "Connected", tone: "text-emerald-400" }
    : c.lastSeen
      ? { dot: "🔴", text: "Not connected", tone: "text-rose-400" }
      : { dot: "⚪️", text: "Not connected yet", tone: "text-muted-foreground" };
  const glow = !active ? "rose" : !c.running ? "rose" : c.paused ? "amber" : "emerald";

  return (
    <Panel glow={glow}>
      <div className="flex items-center gap-4">
        {active ? (
          <PowerOrb
            on={copyOn}
            busy={toggle.isPending}
            label="Copy"
            onChange={(on) => toggle.mutate(!on)}
          />
        ) : (
          <span className="grid h-24 w-24 shrink-0 place-items-center rounded-full border-4 border-rose-500/50 bg-muted font-display text-sm font-black uppercase text-rose-300 sm:h-28 sm:w-28">
            {c.state === "expired" ? "Ran out" : "Off"}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Your OG SIGNAL BOT
          </p>
          <p className={cn("font-display text-xl font-black uppercase", status.tone)}>
            {status.dot} {status.text}
          </p>
          <p className="text-xs text-muted-foreground">
            {[
              c.lastSeen ? `checked in ${agoText(c.lastSeen, now)}` : "start it on your PC",
              c.account ? `MT5 ${c.account}` : null,
              c.balance != null ? `balance ${c.balance.toFixed(2)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {!active
              ? c.state === "expired"
                ? "Access ran out: nothing new opens"
                : "Access switched off"
              : copyOn
                ? "Copy ON · every trade is copied"
                : "Copy OFF · nothing new opens"}
            {active && (
              <span
                className={cn(
                  "ml-2 text-xs",
                  c.daysLeft <= 3 ? "text-amber-300" : "text-muted-foreground",
                )}
              >
                · {daysLeftText(c.daysLeft)}
              </span>
            )}
          </p>
        </div>
      </div>

      {toggle.data && !toggle.data.ok && (
        <p className="mt-2 text-sm text-rose-400">
          Couldn&apos;t save that. Try again in a minute.
        </p>
      )}

      {shown.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {shown.map((p) => (
            <ProblemRow key={p.problem} p={p} onRenew={onRenew} renewing={renewing} />
          ))}
          {compact && problems.length > 1 && (
            <li className="text-xs text-muted-foreground">
              +{problems.length - 1} more on the{" "}
              <Link to="/copier" className="font-semibold text-coin underline">
                Bot page
              </Link>
            </li>
          )}
        </ul>
      ) : (
        c.running &&
        copyOn && (
          <p className="mt-3 text-xs text-muted-foreground">
            All good: MT5 is logged in and Algo Trading is on. New trades copy by themselves.
          </p>
        )
      )}

      {active && c.settings && (
        <div className="mt-3 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="flex items-center gap-2 text-sm font-bold uppercase text-foreground">
              <SlidersHorizontal className="h-4 w-4 text-coin" /> Settings
            </span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              {c.settings.lotSize ? c.settings.lotSize : "Auto lot"} ·{" "}
              {c.settings.pairs === "core" ? "Gold & BTC" : "Every market"} ·{" "}
              {c.settings.maxOpen ? `${c.settings.maxOpen} open` : "bot's max"}
              <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
            </span>
          </button>
          {open && (
            <div className="mt-2">
              <BotSettingsChoices settings={c.settings} onSaved={refresh} />
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {compact && (
          <Button asChild size="sm" variant="secondary">
            <Link to="/copier">
              <Bot className="mr-1.5 h-4 w-4" /> Bot page
            </Link>
          </Button>
        )}
        {telegram && (
          <Button asChild size="sm" variant="secondary">
            <a href={telegram} target="_blank" rel="noreferrer">
              <Send className="mr-1.5 h-4 w-4" /> Status in Telegram
            </a>
          </Button>
        )}
      </div>
    </Panel>
  );
}
