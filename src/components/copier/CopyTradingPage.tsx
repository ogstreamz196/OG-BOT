// Copy OG B0T's trades on your own MT5 account, through your own MetaApi key (the Boss, 2026-12-01):
// a short video and three easy steps, the connect form, then a simple card: copying on/off, the account
// balance and the risk (25% or 50%). Website only. Redesigned 2026-12-04 (components/signals-app/): the
// Boss also gets his full Copy Trader B0T controls here (CopyBotControls).
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowRight,
  Cloud,
  Copy,
  ExternalLink,
  Gauge,
  Layers,
  Link2,
  Loader2,
  Monitor,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRole } from "@/hooks/use-role";
import { CopyBotControls } from "@/components/signals-app/CopyBotControls";
import {
  ChoiceCards,
  LiveBadge,
  Panel,
  PowerOrb,
  SectionTitle,
  SignalsHero,
  StatTile,
} from "@/components/signals-app/ui";
import { connectMyCopy, disconnectMyCopy, getMyCopy, setMyCopy } from "@/lib/member-copy.functions";
import { METAAPI_SIGNUP_URL, METAAPI_TOKEN_URL, BIG_BAND_MIN_BALANCE } from "@/lib/member-copy";

const money = (n: number | null, currency: string) =>
  n == null
    ? "checking…"
    : new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
      }).format(n);

function Steps() {
  return (
    <div className="space-y-4">
      <video
        className="w-full rounded-xl border border-border bg-black"
        src="https://download.fireunlock.co.uk/files/og-hub/admin-apps-og-hub-og-b0t-media/copy-how-to.mp4"
        poster="https://download.fireunlock.co.uk/files/og-hub/admin-apps-og-hub-og-b0t-media/copy-how-to.webp"
        controls
        preload="none"
        playsInline
      />
      <ol className="space-y-3 text-sm text-foreground">
        <li>
          <b>1. Get a MetaApi account.</b> Sign up at{" "}
          <a
            className="text-emerald-400 underline"
            href={METAAPI_SIGNUP_URL}
            target="_blank"
            rel="noreferrer"
          >
            metaapi.cloud <ExternalLink className="inline h-3 w-3" />
          </a>
          . MetaApi is a paid service: you pay MetaApi directly for your own account (OG B0T doesn't
          take any of it).
        </li>
        <li>
          <b>2. Copy your API token.</b> In{" "}
          <a
            className="text-emerald-400 underline"
            href={METAAPI_TOKEN_URL}
            target="_blank"
            rel="noreferrer"
          >
            the MetaApi app <ExternalLink className="inline h-3 w-3" />
          </a>{" "}
          open <b>API access</b> and copy the token (one long line of letters and dots).
        </li>
        <li>
          <b>3. Paste it below</b> with your MT5 <b>account number</b>, <b>password</b> and{" "}
          <b>server</b> (MT5 shows the server when you log in, e.g.{" "}
          <i>VantageInternational-Live 3</i>).
        </li>
      </ol>
      <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
        🔐 Save your MetaApi token somewhere safe (a password manager or notes app). You'll need it
        again if you ever reconnect. Your MT5 password goes straight to MetaApi and is never stored
        by OG B0T.
      </p>
    </div>
  );
}

function ConnectForm({ onDone }: { onDone: () => void }) {
  const connect = useServerFn(connectMyCopy);
  const [f, setF] = useState({ token: "", login: "", password: "", server: "" });
  const go = useMutation({
    mutationFn: () => connect({ data: f }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Connected! Turn copying on when you're ready.");
        onDone();
      } else toast.error(r.error);
    },
    onError: () => toast.error("Couldn't connect just now. Try again."),
  });
  const field = (k: keyof typeof f, label: string, props: Record<string, unknown> = {}) => (
    <label className="block space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        go.mutate();
      }}
    >
      {field("token", "MetaApi API token", {
        placeholder: "Paste your token",
        autoComplete: "off",
      })}
      {field("login", "MT5 account number", { inputMode: "numeric", placeholder: "e.g. 12345678" })}
      {field("password", "MT5 password", { type: "password", autoComplete: "off" })}
      {field("server", "MT5 server", { placeholder: "e.g. VantageInternational-Live 3" })}
      <Button className="w-full" type="submit" disabled={go.isPending}>
        {go.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Connect my MT5
      </Button>
    </form>
  );
}

export function CopyTradingPage() {
  const { isBoss } = useRole();
  const load = useServerFn(getMyCopy);
  const set = useServerFn(setMyCopy);
  const drop = useServerFn(disconnectMyCopy);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["my-copy"],
    queryFn: () => load({ data: {} }),
    refetchInterval: 60_000,
  });
  const refresh = (fresh = false) =>
    fresh
      ? load({ data: { fresh: true } }).then((v) => qc.setQueryData(["my-copy"], v))
      : qc.invalidateQueries({ queryKey: ["my-copy"] });
  const change = useMutation({
    mutationFn: (d: { on?: boolean; risk?: 25 | 50 }) => set({ data: d }),
    onSuccess: (r) => (r.ok ? qc.setQueryData(["my-copy"], r.view) : toast.error(r.error)),
  });
  const v = q.data;
  return (
    <DashboardShell title="Copy trading">
      <div className="mx-auto max-w-3xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
        <SignalsHero
          seed={11}
          badge={
            <LiveBadge>{v?.linked ? (v.on ? "Copying" : "Paused") : "Copy trading"}</LiveBadge>
          }
          title="Copy"
          accent="Trader"
          line="Every OG B0T signal on your own MT5, with its stop loss and take profit at your broker."
          icon={
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-emerald-500/70 bg-emerald-500/15 sm:h-16 sm:w-16">
              <Copy className="h-7 w-7 text-emerald-300" />
            </span>
          }
        />

        {isBoss && <CopyBotControls />}

        {isBoss && (
          <h2 className="pt-2 text-center text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
            Members&apos; own copy (MetaApi)
          </h2>
        )}

        {q.isLoading || !v ? (
          <Panel>
            <div className="h-32 animate-pulse rounded-xl bg-muted/50" />
          </Panel>
        ) : !v.linked ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Panel glow="emerald">
                <Cloud className="h-6 w-6 text-emerald-400" />
                <h3 className="mt-2 font-display text-lg font-black uppercase">Cloud · 24/7</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Runs on MetaApi&apos;s servers, so your computer can be off. You pay MetaApi a
                  monthly fee directly. Set up below.
                </p>
              </Panel>
              <Panel>
                <Monitor className="h-6 w-6 text-emerald-400" />
                <h3 className="mt-2 font-display text-lg font-black uppercase">Free on your PC</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  No MetaApi fee. Copies while your Windows PC is on with MT5 open.
                </p>
                <a
                  href="/copier"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-emerald-400 underline"
                >
                  Get the OG SIGNAL BOT <ArrowRight className="h-3 w-3" />
                </a>
              </Panel>
            </div>
            <Panel>
              <SectionTitle icon={<PlayCircle className="h-4 w-4 text-emerald-400" />}>
                Three easy steps
              </SectionTitle>
              <Steps />
            </Panel>
            <Panel glow="emerald">
              <SectionTitle icon={<Link2 className="h-4 w-4 text-emerald-400" />}>
                Connect your MT5
              </SectionTitle>
              <ConnectForm onDone={() => refresh(true)} />
            </Panel>
          </>
        ) : (
          <>
            <Panel glow={v.on ? "emerald" : undefined}>
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <PowerOrb
                  on={v.on}
                  busy={change.isPending}
                  label="Copying"
                  onChange={(on) => change.mutate({ on })}
                />
                <div className="w-full min-w-0 flex-1 text-center sm:text-left">
                  <p className="font-display text-xl font-black uppercase">
                    {v.on ? "Copying is on" : "Copying is off"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    MT5 {v.login} · {v.server}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-left">
                    <StatTile
                      icon={<Wallet className="h-3 w-3" />}
                      label="Account balance"
                      value={money(v.balance, v.currency)}
                      hint={
                        <button
                          type="button"
                          onClick={() => refresh(true)}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-400"
                        >
                          <RefreshCw className="h-3 w-3" /> Refresh
                        </button>
                      }
                    />
                    <StatTile
                      icon={<Layers className="h-3 w-3" />}
                      label="Lot now"
                      value={`${v.lotNow.fx ?? "–"}`}
                      hint={`gold ${v.lotNow.gold ?? "–"} lot`}
                    />
                  </div>
                </div>
              </div>
            </Panel>
            <Panel>
              <SectionTitle icon={<Gauge className="h-4 w-4 text-emerald-400" />}>
                Risk size
              </SectionTitle>
              <ChoiceCards
                value={v.risk}
                busy={change.isPending}
                onPick={(risk) => change.mutate({ risk })}
                options={([25, 50] as const).map((r) => ({
                  value: r,
                  title: `${r}%`,
                  sub:
                    r === 25 ? "0.01 – 0.05 lot" : `0.1 – 0.5 lot · over $${BIG_BAND_MIN_BALANCE}`,
                  locked: r === 50 && !v.bigBandAllowed,
                }))}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Lots grow with your balance; gold, crypto and indices always use the smallest.
              </p>
              {v.note && <p className="mt-2 text-xs text-amber-300">⚠️ {v.note}</p>}
            </Panel>
            <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" /> Every copy carries the
              signal&apos;s stop loss and take profit at your broker. Trading carries risk: only use
              money you can afford to lose.
            </p>
            <Button
              variant="ghost"
              className="w-full text-rose-400"
              onClick={async () => {
                if (!confirm("Disconnect your MT5 account? Copying stops.")) return;
                await drop();
                refresh();
              }}
            >
              Disconnect
            </Button>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
