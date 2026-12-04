// The Boss's Copy Trader B0T controls in the OG Signals app (the Boss, 2026-12-04: "everything from copy bot
// controls ..."). The same switches as the Telegram card and the control room: every tap goes through
// setTradingSwitch → applyCopierAction, so changing one here changes it in Telegram within seconds.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bitcoin,
  Brain,
  Coins,
  Crosshair,
  Gauge,
  Globe,
  Layers,
  Radio,
  Shield,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { RISK_STEPS } from "@/lib/risk-sizing";
import { LOT_BANDS, type LotBand } from "@/lib/copy-feed";
import { aimTargetOf } from "@/lib/dollar-ladder";
import {
  getRiskSetting,
  getTradingSwitches,
  setRiskSetting,
  setTradingSwitch,
  type TradingSwitches,
} from "@/lib/trading-switches.functions";
import { ChoiceCards, Panel, PowerOrb, SectionTitle, Stepper, ToggleTile } from "./ui";

const KEY = ["boss", "trading-switches"] as const;
const BANDS: LotBand[] = ["small", "medium", "large"];
const BAND_NAME: Record<LotBand, string> = { small: "Small", medium: "Medium", large: "Large" };

export function CopyBotControls() {
  const qc = useQueryClient();
  const get = useServerFn(getTradingSwitches);
  const set = useServerFn(setTradingSwitch);
  const getRisk = useServerFn(getRiskSetting);
  const setRisk = useServerFn(setRiskSetting);
  const q = useQuery({ queryKey: KEY, queryFn: () => get(), refetchInterval: 30_000 });
  const riskQ = useQuery({ queryKey: ["mt5-risk"], queryFn: () => getRisk() });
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
  const saveRisk = useMutation({
    mutationFn: (riskPct: number) => setRisk({ data: { riskPct } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["mt5-risk"] });
      toast.success("Account risk saved");
    },
    onError: () => toast.error("Couldn't save that. Try again."),
  });

  const s = q.data;
  if (q.isError)
    return (
      <Panel>
        <p className="text-sm text-rose-400">
          Couldn't load the copy bot controls. Refresh to try again.
        </p>
      </Panel>
    );
  if (!s)
    return (
      <Panel>
        <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
      </Panel>
    );

  const busy = flip.isPending;
  const st = s.settings;
  const g = s.board?.group;
  const markets = st.markets ?? ["XAUUSD", "BTCUSD"];
  const tap = (a: string) => flip.mutate(a);
  const onOff = (v: boolean) => (v ? "on" : "off");

  return (
    <div className="space-y-4">
      <Panel glow="emerald">
        <SectionTitle icon={<SlidersHorizontal className="h-4 w-4 text-emerald-400" />}>
          Copy Trader B0T · your controls
        </SectionTitle>
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <PowerOrb
            on={!st.paused}
            busy={busy}
            label="Copy on your account"
            onChange={(v) => tap(v ? "cs:resume" : "cs:pause")}
          />
          <div className="w-full min-w-0 flex-1 space-y-2">
            <p className="text-center text-sm font-bold sm:text-left">
              {st.paused
                ? "Copy is OFF: no new trades on your account. Open trades are still managed."
                : "Copy is ON: your account trades every signal."}
            </p>
            {g && (
              <ToggleTile
                icon={<Radio className="h-4 w-4" />}
                label="Signals posting"
                hint="The one switch that starts and stops the signals bot posting to the group."
                on={g.posting}
                busy={busy}
                onChange={(v) => tap(`eg:posting:${onOff(v)}`)}
              />
            )}
          </div>
        </div>
        {s.board?.status.length ? (
          <ul className="mt-4 space-y-1 rounded-xl border border-border/70 bg-background/50 p-3 text-xs">
            {s.board.status.map((l) => (
              <li key={l} className={l.startsWith("⚠️") ? "text-amber-300" : "text-foreground/90"}>
                {l}
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <Panel>
        <SectionTitle icon={<Layers className="h-4 w-4 text-emerald-400" />}>
          Lot size range
        </SectionTitle>
        <ChoiceCards
          value={st.lotBand ?? null}
          busy={busy}
          onPick={(b) => tap(`cs:band:${b}`)}
          options={BANDS.map((b) => ({
            value: b,
            title: BAND_NAME[b],
            sub: `${LOT_BANDS[b][0]} – ${LOT_BANDS[b][1]} lot`,
          }))}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Every copier trades inside this range. On your account the lot follows how each market and
          side has really been doing: a losing side trades the bottom of the range.
        </p>
      </Panel>

      <Panel>
        <SectionTitle icon={<Wallet className="h-4 w-4 text-emerald-400" />}>
          Account risk
        </SectionTitle>
        <ChoiceCards
          value={riskQ.data?.riskPct ?? null}
          busy={saveRisk.isPending || riskQ.isLoading}
          onPick={(p) => saveRisk.mutate(p)}
          options={RISK_STEPS.map((p) => ({ value: p, title: `${p}%`, sub: "of the balance" }))}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Shared across every open trade. Each step up also grows TP1 by 50%.
        </p>
      </Panel>

      <Panel>
        <SectionTitle icon={<Globe className="h-4 w-4 text-emerald-400" />}>Markets</SectionTitle>
        <div className="grid gap-2 sm:grid-cols-2">
          <ToggleTile
            icon={<Coins className="h-4 w-4" />}
            label="Copy gold"
            hint="Copiers trade gold signals."
            on={markets.includes("XAUUSD")}
            busy={busy}
            onChange={() => tap("cs:mk:XAUUSD")}
          />
          <ToggleTile
            icon={<Bitcoin className="h-4 w-4" />}
            label="Copy bitcoin"
            hint="Copiers trade bitcoin signals."
            on={markets.includes("BTCUSD")}
            busy={busy}
            onChange={() => tap("cs:mk:BTCUSD")}
          />
          {g && (
            <>
              <ToggleTile
                icon={<Coins className="h-4 w-4" />}
                label="Gold signals in the group"
                hint="Off: gold is followed silently."
                on={g.gold}
                busy={busy}
                onChange={(v) => tap(`eg:gold:${onOff(v)}`)}
              />
              <ToggleTile
                icon={<Bitcoin className="h-4 w-4" />}
                label="Bitcoin signals in the group"
                hint="Off: bitcoin is followed silently."
                on={g.bitcoin}
                busy={busy}
                onChange={(v) => tap(`eg:bitcoin:${onOff(v)}`)}
              />
              <ToggleTile
                icon={<Globe className="h-4 w-4" />}
                label="All other pairs"
                hint="Silver, oil, forex and the rest."
                on={g.pairs}
                busy={busy}
                onChange={(v) => tap(`eg:pairs:${onOff(v)}`)}
              />
            </>
          )}
        </div>
      </Panel>

      <Panel>
        <SectionTitle icon={<Gauge className="h-4 w-4 text-emerald-400" />}>
          Limits and timing
        </SectionTitle>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stepper
            label="Max trades"
            value={st.maxOpen ?? 6}
            busy={busy}
            onStep={(d) => tap(`cs:open:${d * 5}`)}
            hint={st.hft ? "High-frequency fills to 10 on its own." : undefined}
          />
          <Stepper
            label="Hold"
            value={st.holdMin ? `${st.holdMin}m` : "Off"}
            busy={busy}
            onStep={(d) => tap(`cs:hold:${d * 5}`)}
          />
          <Stepper
            label="Late join"
            value={`${st.maxLateMinutes ?? 5}m`}
            busy={busy}
            onStep={(d) => tap(`cs:late:${d * 5}`)}
          />
          <Stepper
            label="Charts up to"
            value={(s.board?.frameMax ?? 60) >= 60 ? "1h" : `${s.board?.frameMax}m`}
            busy={busy}
            onStep={(d) => tap(`ef:${d}`)}
          />
        </div>
      </Panel>

      <Panel>
        <SectionTitle icon={<Target className="h-4 w-4 text-emerald-400" />}>
          Profit taking
        </SectionTitle>
        <div className="grid gap-2 sm:grid-cols-2">
          <ToggleTile
            icon={<Target className="h-4 w-4" />}
            label={`Aim low ($${aimTargetOf(st.aimLowUsd)} target)`}
            hint="Every trade aims for the target, locks profit on the way and trails from near it."
            on={!!st.aimLow}
            busy={busy}
            onChange={(v) => tap(`cs:aimlow:${onOff(v)}`)}
          />
          {st.aimLow && (
            <Stepper
              label="Aim low target"
              value={`$${aimTargetOf(st.aimLowUsd)}`}
              busy={busy}
              onStep={(d) => tap(`cs:aimusd:${d}`)}
            />
          )}
          <ToggleTile
            icon={<Coins className="h-4 w-4" />}
            label="Bank $1+ every 10 min"
            hint="Trades $1 or more in profit are closed every 10 minutes."
            on={st.bank10 !== false}
            busy={busy}
            onChange={(v) => tap(`cs:bank10:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<Shield className="h-4 w-4" />}
            label="Meta trade SL"
            hint="A trailing stop follows your own MetaTrader trades (you can still move it)."
            on={st.metaTradeSl !== false}
            busy={busy}
            onChange={(v) => tap(`cs:metasl:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<Zap className="h-4 w-4" />}
            label="Rebate mode"
            hint="A trade in profit after the spread trails its stop at once."
            on={st.useBrokerStop === false}
            busy={busy}
            onChange={(v) => tap(`cs:stop:${v ? "off" : "on"}`)}
          />
        </div>
      </Panel>

      <Panel>
        <SectionTitle icon={<Brain className="h-4 w-4 text-emerald-400" />}>
          Strategies
        </SectionTitle>
        <div className="grid gap-2 sm:grid-cols-2">
          <ToggleTile
            icon={<Zap className="h-4 w-4" />}
            label="High-frequency (HFT)"
            hint="Faster checks, 10 trades open from the quick charts, limit orders waiting at the broker."
            on={!!st.hft}
            busy={busy}
            onChange={(v) => tap(`cs:hft:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<Crosshair className="h-4 w-4" />}
            label="Sniper entries"
            hint="Wait at the last gap or a retest with a limit order."
            on={s.strategies.sniper}
            busy={busy}
            onChange={(v) => tap(`es:sniper:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<Shield className="h-4 w-4" />}
            label="Counter-trend hedges"
            hint="When open trades all lean one way, look for a reversal."
            on={s.strategies.hedges}
            busy={busy}
            onChange={(v) => tap(`es:hedges:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<Layers className="h-4 w-4" />}
            label="Range hedging"
            hint="Sideways market: a buy near the floor, a sell near the ceiling."
            on={s.strategies.rangeHedge}
            busy={busy}
            onChange={(v) => tap(`es:rangeHedge:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<Brain className="h-4 w-4" />}
            label="Patterns alongside"
            hint="Proven setups post beside the main engine."
            on={s.strategies.patternsAlongside}
            busy={busy}
            onChange={(v) => tap(`es:patternsAlongside:${onOff(v)}`)}
          />
          <ToggleTile
            icon={<TrendingUp className="h-4 w-4" />}
            label="Trend follow (tight stop)"
            hint="Only with the bigger trend, half the usual stop."
            on={s.strategies.trendTight}
            busy={busy}
            onChange={(v) => tap(`es:trendTight:${onOff(v)}`)}
          />
          {g && (
            <ToggleTile
              icon={<Brain className="h-4 w-4" />}
              label="AI desk double-check"
              hint="Engine alerts wait for the AI desk to agree. Skipped while HFT is on."
              on={g.deskCheck}
              busy={busy}
              onChange={(v) => tap(`eg:deskCheck:${onOff(v)}`)}
            />
          )}
        </div>
      </Panel>
    </div>
  );
}
