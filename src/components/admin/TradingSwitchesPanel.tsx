import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { RISK_STEPS } from "@/lib/risk-sizing";
import {
  getRiskSetting,
  getTradingSwitches,
  setRiskSetting,
  setTradingSwitch,
  type TradingSwitches,
} from "@/lib/trading-switches.functions";
import { AdminSection } from "./AdminSection";

const KEY = ["boss", "trading-switches"] as const;

type Row = {
  label: string;
  hint: string;
  on: (s: TradingSwitches) => boolean;
  /** The copier card's own action for this switch, given the new state. */
  action: (next: boolean) => string;
};

/**
 * The two switches (the Boss, 2026-11-28): Signals on/off is the only thing
 * that starts or stops the signals; Copy is the Boss's own account (MT5
 * auto-trading and his copier), never anyone else's.
 */
const GROUP: Row[] = [
  {
    label: "Signals",
    hint: "The one switch that starts and stops the signals bot posting to the group. Nothing else stops it.",
    on: (s) => s.board?.group.posting ?? true,
    action: (v) => `eg:posting:${v ? "on" : "off"}`,
  },
  {
    label: "Copy (your account)",
    hint: "On: your account trades every signal and the group's results show your account. Off: no new trades on your account, and the results show the demo account. Members switch their own copy.",
    on: (s) => !s.settings.paused,
    action: (v) => (v ? "cs:resume" : "cs:pause"),
  },
];

const MARKETS: Row[] = [
  {
    label: "Gold signals",
    hint: "Gold alerts go to the group. Off: gold is followed silently.",
    on: (s) => s.board?.group.gold ?? true,
    action: (v) => `eg:gold:${v ? "on" : "off"}`,
  },
  {
    label: "Bitcoin signals",
    hint: "Bitcoin alerts go to the group. Off: bitcoin is followed silently.",
    on: (s) => s.board?.group.bitcoin ?? true,
    action: (v) => `eg:bitcoin:${v ? "on" : "off"}`,
  },
  {
    label: "All other pairs",
    hint: "Every other pair (silver, oil, forex and the rest). Off: they are followed silently.",
    on: (s) => s.board?.group.pairs ?? true,
    action: (v) => `eg:pairs:${v ? "on" : "off"}`,
  },
];

const DESK: Row[] = [
  {
    label: "AI desk double-check",
    hint: "Engine alerts wait for the AI desk to agree (10-20 seconds). Skipped while high-frequency is on. The confidence floor never changes.",
    on: (s) => s.board?.group.deskCheck ?? true,
    action: (v) => `eg:deskCheck:${v ? "on" : "off"}`,
  },
];

const COPYING: Row[] = [
  {
    label: "Gold (XAUUSD)",
    hint: "Copy gold signals.",
    on: (s) => (s.settings.markets ?? ["XAUUSD", "BTCUSD"]).includes("XAUUSD"),
    action: () => "cs:mk:XAUUSD",
  },
  {
    label: "Bitcoin (BTCUSD)",
    hint: "Copy Bitcoin signals.",
    on: (s) => (s.settings.markets ?? ["XAUUSD", "BTCUSD"]).includes("BTCUSD"),
    action: () => "cs:mk:BTCUSD",
  },
  {
    label: "Rebate mode",
    hint: "On: a trade in profit after the spread trails its stop at once (more wins), and new trades open on the 1-minute reversal, for the broker's rebate. Off: normal exits.",
    on: (s) => s.settings.useBrokerStop === false,
    action: (v) => `cs:stop:${v ? "off" : "on"}`,
  },
];

const STRATEGIES: Row[] = [
  {
    label: "High-frequency (HFT)",
    hint: "Faster checks, and flood rules built in: keeps 10 trades open from the 1-minute charts (tight stops, $2 targets, 2 per market, strongest first), plus limit orders waiting at the broker (5 per pair; 5 in all, 10 from $500, 20 from $1,000).",
    on: (s) => !!s.settings.hft,
    action: (v) => `cs:hft:${v ? "on" : "off"}`,
  },
  {
    label: "Sniper entries",
    hint: "Wait at the last gap or a retest with a limit order, tight stop behind the structure.",
    on: (s) => s.strategies.sniper,
    action: (v) => `es:sniper:${v ? "on" : "off"}`,
  },
  {
    label: "Counter-trend hedges",
    hint: "When open trades all lean one way, look for a reversal on the other side.",
    on: (s) => s.strategies.hedges,
    action: (v) => `es:hedges:${v ? "on" : "off"}`,
  },
  {
    label: "Range hedging",
    hint: "In a sideways market, a buy near the floor and a sell near the ceiling.",
    on: (s) => s.strategies.rangeHedge,
    action: (v) => `es:rangeHedge:${v ? "on" : "off"}`,
  },
  {
    label: "Patterns alongside",
    hint: "Setups the learning has proven post beside the main engine, not only when it waits.",
    on: (s) => s.strategies.patternsAlongside,
    action: (v) => `es:patternsAlongside:${v ? "on" : "off"}`,
  },
  {
    label: "Trend follow (tight stop)",
    hint: "Only trades going with the bigger trend, stop at half the usual distance, one target at 1.5x. On by default.",
    on: (s) => s.strategies.trendTight,
    action: (v) => `es:trendTight:${v ? "on" : "off"}`,
  },
];

/**
 * Trading switches on the website: the same switches as the Copy Trader B0T's
 * ⚙️ Copier settings card, saved through the very same code, so flipping one
 * here or in Telegram does exactly the same thing.
 */
export function TradingSwitchesPanel() {
  const qc = useQueryClient();
  const get = useServerFn(getTradingSwitches);
  const set = useServerFn(setTradingSwitch);
  const q = useQuery({ queryKey: KEY, queryFn: () => get() });
  const getRisk = useServerFn(getRiskSetting);
  const setRisk = useServerFn(setRiskSetting);
  const riskQ = useQuery({ queryKey: ["mt5-risk"], queryFn: () => getRisk() });
  const saveRisk = useMutation({
    mutationFn: (riskPct: number) => setRisk({ data: { riskPct } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mt5-risk"] });
      toast.success("Account risk saved");
    },
    onError: () => toast.error("Couldn't save that. Try again."),
  });
  const flip = useMutation({
    mutationFn: (action: string) => set({ data: { action } }),
    onSuccess: (r) => {
      qc.setQueryData(KEY, {
        settings: r.settings,
        strategies: r.strategies,
        board: r.board ?? qc.getQueryData<TradingSwitches>(KEY)?.board,
      });
      if (r.ok) toast.success(r.toast);
      else toast(r.toast);
    },
    onError: () => toast.error("Couldn't save that. Try again."),
  });
  const s = q.data;
  const busy = flip.isPending || q.isLoading;

  const rows = (list: Row[]) =>
    s ? (
      <ul className="divide-y divide-border/60">
        {list.map((r) => {
          const on = r.on(s);
          return (
            <li key={r.label} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <div className="text-sm font-semibold">
                  {r.label}{" "}
                  <span className={on ? "text-emerald-400" : "text-rose-400"}>
                    {on ? "ON" : "OFF"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{r.hint}</p>
              </div>
              <Switch
                checked={on}
                disabled={busy}
                onCheckedChange={(v) => flip.mutate(r.action(v))}
                aria-label={r.label}
              />
            </li>
          );
        })}
      </ul>
    ) : null;

  return (
    <AdminSection
      icon={<SlidersHorizontal className="h-5 w-5 text-emerald-400" />}
      title="Trading switches"
      subtitle="The switchboard for the signals group and the copier: the same switches as the Copy Trader B0T's ⚙️ Copier settings card. Changing one here changes it there too, within seconds."
      action={busy ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
    >
      {q.isError ? (
        <p className="text-sm text-rose-400">Couldn't load the switches. Refresh to try again.</p>
      ) : !s ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Your two switches
            </h3>
            {s.board?.status.length ? (
              <ul className="mt-1 space-y-0.5 rounded-lg border border-border bg-card/60 p-2 text-xs">
                {s.board.status.map((l) => (
                  <li
                    key={l}
                    className={l.startsWith("⚠️") ? "text-amber-300" : "text-foreground/90"}
                  >
                    {l}
                  </li>
                ))}
              </ul>
            ) : null}
            {rows(GROUP)}
            {rows(MARKETS)}
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Copier settings (lots and pairs for every copier)
            </h3>
            {rows(COPYING)}
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Account risk
            </h3>
            <p className="mb-2 text-xs text-muted-foreground">
              Share of your whole balance risked across every open trade together. Each step up in
              risk also grows TP1 by 50%. Lots are worked out from your live balance.
            </p>
            <div className="flex flex-wrap gap-2">
              {RISK_STEPS.map((pct) => {
                const on = riskQ.data?.riskPct === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    disabled={saveRisk.isPending || riskQ.isLoading}
                    onClick={() => saveRisk.mutate(pct)}
                    aria-pressed={on}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-semibold transition disabled:opacity-60 ${
                      on
                        ? "border-emerald-400/70 bg-emerald-500/15 text-foreground"
                        : "border-border bg-card/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Most trades open at once
            </h3>
            {s.settings.hft ? (
              <p className="text-xs text-muted-foreground">No limit while high-frequency is on.</p>
            ) : (
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => flip.mutate("cs:open:-1")}
                  aria-label="One fewer trade"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-60"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="min-w-[3ch] text-center text-lg font-bold">
                  {s.settings.maxOpen ?? 6}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => flip.mutate("cs:open:1")}
                  aria-label="One more trade"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-border hover:bg-muted disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Strategies (several can run at once)
            </h3>
            {rows(STRATEGIES)}
            {rows(DESK)}
          </div>
        </div>
      )}
    </AdminSection>
  );
}
