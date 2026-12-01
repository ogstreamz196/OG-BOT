// Copy OG B0T's trades on your own MT5 account, through your own MetaApi key (the Boss, 2026-12-01):
// a short video and three easy steps, the connect form, then a simple card: copying on/off, the account
// balance and the risk (25% or 50%). Website only.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
    <DashboardShell title="📈 Copy trading">
      <div className="mx-auto max-w-xl space-y-6 p-4">
        {q.isLoading || !v ? (
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        ) : !v.linked ? (
          <>
            <p className="text-sm text-muted-foreground">
              Copy every OG B0T signal on your own MT5 account, automatically. Three easy steps,
              then turn copying on here or in the Copy Trader B0T on Telegram (send /copy):
            </p>
            <div className="grid gap-2 rounded-lg border border-border p-3 text-xs text-muted-foreground sm:grid-cols-2">
              <p>
                <b className="text-foreground">☁️ Cloud (MetaApi, below):</b> runs 24/7 on
                MetaApi&apos;s servers, so your computer can be off. Costs a monthly MetaApi fee.
              </p>
              <p>
                <b className="text-foreground">🖥 Free on your Windows PC:</b> no MetaApi fee, but it
                only copies while your PC is on with MT5 open.{" "}
                <a href="/copier" className="font-semibold text-emerald-400 underline">
                  Set up the free copier
                </a>
              </p>
            </div>
            <Steps />
            <ConnectForm onDone={() => refresh(true)} />
          </>
        ) : (
          <div className="space-y-5 rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold text-foreground">
                  {v.on ? "🟢 Copying ON" : "⚪ Copying OFF"}
                </div>
                <div className="text-xs text-muted-foreground">
                  MT5 {v.login} · {v.server}
                </div>
              </div>
              <Switch
                checked={v.on}
                disabled={change.isPending}
                onCheckedChange={(on) => change.mutate({ on })}
              />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-muted-foreground">Account balance</div>
                <div className="text-xl font-bold text-foreground">
                  {money(v.balance, v.currency)}
                </div>
              </div>
              <Button
                size="icon"
                variant="secondary"
                aria-label="Refresh balance"
                onClick={() => refresh(true)}
              >
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground">Risk size</div>
              <div className="grid grid-cols-2 gap-2">
                {([25, 50] as const).map((r) => {
                  const locked = r === 50 && !v.bigBandAllowed;
                  return (
                    <Button
                      key={r}
                      variant={v.risk === r ? "default" : "secondary"}
                      disabled={change.isPending || locked}
                      onClick={() => change.mutate({ risk: r })}
                    >
                      {locked && <Lock className="mr-1 h-3 w-3" />} {r}%
                    </Button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                25%: 0.01 to 0.05 lots. 50%: 0.1 to 0.5 lots, for balances over $
                {BIG_BAND_MIN_BALANCE}. Lots grow with your balance; gold, crypto and indices always
                use the smallest. Now: gold {v.lotNow.gold ?? "–"} lot · other pairs{" "}
                {v.lotNow.fx ?? "–"} lot.
              </p>
            </div>
            {v.note && <p className="text-xs text-amber-300">⚠️ {v.note}</p>}
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-400" /> Every copy carries the signal's
              stop loss and take profit at your broker. Trading carries risk: only use money you can
              afford to lose.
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
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
