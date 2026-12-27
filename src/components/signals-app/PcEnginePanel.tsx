import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Cpu, Download, Loader2, Play, Power, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { engineSummary } from "@/lib/signal-engine";
import { pcCheckLine } from "@/lib/pc-check";
import {
  approveEngine,
  getEngineStatus,
  sendEngineCmd,
  setEngineStop,
  unpairEngineFn,
} from "@/lib/signal-engine.functions";

const ago = (iso?: string) => {
  const s = iso ? Math.round((Date.now() - Date.parse(iso)) / 1000) : NaN;
  if (!Number.isFinite(s)) return "never";
  return s < 90
    ? `${s}s ago`
    : s < 5400
      ? `${Math.round(s / 60)} min ago`
      : `${Math.round(s / 3600)} h ago`;
};

/**
 * The OG SIGNAL ENGINE on the Boss's PC: connection status and switch, power (shut down, restart, cancel),
 * scan now, pairing and the installer. The same controls are in Telegram (/pc) and the desktop app.
 */
export function PcEnginePanel() {
  const qc = useQueryClient();
  const status = useServerFn(getEngineStatus);
  const approve = useServerFn(approveEngine);
  const stop = useServerFn(setEngineStop);
  const order = useServerFn(sendEngineCmd);
  const unpair = useServerFn(unpairEngineFn);
  const q = useQuery({ queryKey: ["pc-engine"], queryFn: () => status(), refetchInterval: 10_000 });
  const [code, setCode] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["pc-engine"] });

  // The answer shows under the button too: the PC's setup window can cover the pop-up messages.
  const [said, setSaid] = useState<{ good: boolean; text: string } | null>(null);
  const ok = useMutation({
    mutationFn: () => approve({ data: { code: code.trim() } }),
    onMutate: () => setSaid(null),
    onSuccess: (r) => {
      const msg = r.ok
        ? "Approved. The PC finishes setting up in a few seconds."
        : "That code isn't waiting (codes last 15 minutes). Run the file again for a new one.";
      setSaid({ good: r.ok, text: msg });
      if (r.ok) {
        toast.success(msg);
        setCode("");
      } else toast.error(msg);
      refresh();
    },
    onError: (e: Error) => {
      const msg = `Approve didn't go through: ${e.message || "no answer"}. Try again, or send /pc ${code.trim()} to the Copy Trader B0T.`;
      setSaid({ good: false, text: msg });
      toast.error(msg);
    },
  });
  const toggle = useMutation({
    mutationFn: (s: boolean) => stop({ data: { stop: s } }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const send = useMutation({
    mutationFn: (cmd: "shutdown" | "restart" | "cancel" | "scan" | "update") =>
      order({ data: { cmd } }),
    onSuccess: () => {
      toast.success("Order saved. The PC picks it up within 10 seconds.");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const forget = useMutation({ mutationFn: () => unpair(), onSuccess: refresh });

  const d = q.data;
  const b = d?.beat ?? null;
  const live = !!d?.running;
  const power = (cmd: "shutdown" | "restart") =>
    confirm(
      cmd === "shutdown"
        ? "Shut down the PC in 60 seconds? The cloud runs the signals until it's back."
        : "Restart the PC in 60 seconds? The cloud covers the signals meanwhile.",
    ) && send.mutate(cmd);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-primary/30 bg-card p-4 shadow-card">
        {q.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Cpu
                className={live ? "h-7 w-7 text-emerald-400" : "h-7 w-7 text-muted-foreground"}
              />
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold">
                  {engineSummary(b, !!d?.stopped, !!d?.paired)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Heartbeat {ago(b?.at)}
                  {b?.scan && ` · scan ${ago(b.scan.at)}${b.scan.ok ? "" : " (failed)"}`}
                  {b?.watch && ` · watch ${ago(b.watch.at)}${b.watch.ok ? "" : " (failed)"}`}
                  {b?.version && ` · version ${b.version}`}
                  {b?.lanIp && ` · ${b.lanIp}`}
                </p>
                {b?.store && (
                  <p className="text-xs text-muted-foreground">
                    Learning data on the PC: {b.store.shadows.toLocaleString("en-GB")} shadow trades
                    · {b.store.mb} MB
                    {b.store.backupAt ? ` · backed up ${ago(b.store.backupAt)}` : ""}
                  </p>
                )}
                {pcCheckLine(b?.pc) && (
                  <p className="text-xs text-muted-foreground">This PC: {pcCheckLine(b?.pc)}</p>
                )}
                {b?.mt5 && (
                  <p className={`text-xs ${b.mt5.ok ? "text-emerald-400" : "text-amber-400"}`}>
                    Prices:{" "}
                    {b.mt5.ok
                      ? `${b.mt5.note}${b.mt5.server ? ` (${b.mt5.server})` : ""}`
                      : `${b.mt5.note}; using the cloud's prices meanwhile`}
                  </p>
                )}
                {b?.practice && (
                  <p className="text-xs text-muted-foreground">
                    Practice: {b.practice.markets} more Vantage markets read nonstop (round{" "}
                    {b.practice.round}, {b.practice.read.toLocaleString("en-GB")} charts,{" "}
                    {b.practice.setups.toLocaleString("en-GB")} setups practised; never posted)
                  </p>
                )}
                {b?.records && (
                  <p className="text-xs text-muted-foreground">
                    Market records (30 days, after the spread): {b.records.good} market-sessions
                    proven, {b.records.bad} held back, {b.records.learning} still learning
                  </p>
                )}
                {b?.ai && (
                  <p className="text-xs text-muted-foreground">
                    Free AI on this PC:{" "}
                    {b.ai.ok
                      ? `ready, answers in ${((b.ai.ms ?? 0) / 1000).toFixed(1)}s (takes desk seats so fewer online AI calls are used)`
                      : `${b.ai.note} (the desk uses the online AI meanwhile)`}
                  </p>
                )}
                {q.data?.laptop && (
                  <p className="text-xs text-muted-foreground">
                    Laptop ({q.data.laptop.host}):{" "}
                    {q.data.laptop.online ? (
                      <span className="text-emerald-400">online</span>
                    ) : (
                      `offline, last seen ${new Date(q.data.laptop.at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}`
                    )}
                    {q.data.laptop.online &&
                      ` · ${q.data.laptop.gpu ? `graphics card: ${q.data.laptop.gpu}` : "no graphics card plugged in"} · AI ${q.data.laptop.ai ? "running" : "not running"} · Tailscale ${q.data.laptop.tailscale ? "on" : "off"}`}
                  </p>
                )}
                {b?.gpu && (
                  <p className="text-xs text-muted-foreground">
                    Graphics-card PC:{" "}
                    {b.gpu.ok
                      ? `helping, answers in ${((b.gpu.ms ?? 0) / 1000).toFixed(1)}s (takes every analyst while it's free)`
                      : b.gpu.note}
                  </p>
                )}
                {b?.powerAt && (
                  <p className="text-xs text-amber-400">
                    Power change at {new Date(b.powerAt).toLocaleTimeString("en-GB")}
                  </p>
                )}
                {b?.cmdNote && (
                  <p className="text-xs text-muted-foreground">Last order: {b.cmdNote}</p>
                )}
              </div>
              {d?.paired && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  {d.stopKnown ? "Connection" : "Connection unknown"}
                  <Switch
                    checked={d.stopKnown && !d.stopped}
                    disabled={toggle.isPending || !d.stopKnown}
                    onCheckedChange={(on) => toggle.mutate(!on)}
                  />
                </label>
              )}
            </div>
            {d?.paired && (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Button
                  variant="outline"
                  disabled={!live || send.isPending}
                  onClick={() => send.mutate("scan")}
                >
                  <Play className="mr-2 h-4 w-4" /> Scan now
                </Button>
                {/* Restarts just the engine so its starter fetches the latest version (2026-12-20). */}
                <Button
                  variant="outline"
                  disabled={!live || send.isPending}
                  onClick={() => send.mutate("update")}
                >
                  <RotateCcw className="mr-2 h-4 w-4" /> Update engine now
                </Button>
                <Button
                  variant="outline"
                  disabled={!live || send.isPending}
                  onClick={() => power("restart")}
                >
                  <RotateCcw className="mr-2 h-4 w-4" /> Restart PC
                </Button>
                <Button
                  variant="outline"
                  className="border-rose-500/40 text-rose-400"
                  disabled={!live || send.isPending}
                  onClick={() => power("shutdown")}
                >
                  <Power className="mr-2 h-4 w-4" /> Shut down PC
                </Button>
                <Button
                  variant="outline"
                  disabled={send.isPending}
                  onClick={() => send.mutate("cancel")}
                >
                  <X className="mr-2 h-4 w-4" /> Cancel shutdown
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {d?.keyRefused && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <p className="font-semibold text-amber-400">
            {b?.host ?? "The engine PC"} isn't getting updates
          </p>
          <p className="mt-1 text-muted-foreground">
            It still runs the signals, but it needs a new key. On that PC, download this file,
            double-click it and say Yes. It shows a code: put it in the box below and tap Approve.
            Your data and settings stay as they are.
          </p>
          <Button className="mt-3" asChild>
            <a
              href="/api/public/signal-engine?file=reconnect"
              download="RECONNECT-OG-SIGNAL-ENGINE.bat"
            >
              <Download className="mr-2 h-4 w-4" /> Reconnect this PC
            </a>
          </Button>
        </div>
      )}

      {d?.paired && (
        <div className="rounded-xl border border-border bg-card/60 p-4 text-sm">
          <p className="font-semibold">Turn the PC on (Wake-on-LAN)</p>
          <p className="mt-1 text-muted-foreground">
            A switched-off PC can only be woken by a device on your home network: your router's
            Wake-on-LAN page, or a Wake-on-LAN app on your phone while it's on your Wi-Fi.
            {b?.mac ? (
              <>
                {" "}
                Your PC's address: <span className="font-mono text-foreground">{b.mac}</span>
                {b.lanIp ? <> on {b.lanIp}</> : null}.
              </>
            ) : (
              " The PC's address shows here once the engine has run."
            )}
          </p>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card/60 p-4 text-sm">
        <p className="font-semibold">Set up the PC (once)</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>On the PC, download the installer below.</li>
          <li>
            Double-click it and say Yes when Windows asks. It asks where the program and the data go
            (any drive in the PC), installs Node.js, and makes folders for the database, backups,
            exports and logs.
          </li>
          <li>It shows a code: type it here and tap Approve.</li>
          <li>
            The desktop gets an <b>OG B0T Control</b> icon: your data explorer and engine controls.
          </li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          {/* A plain link to the file (no secrets in it), so every browser saves it. */}
          <Button variant="outline" asChild>
            <a
              href="/api/public/signal-engine?file=install"
              download="INSTALL-OG-SIGNAL-ENGINE.bat"
            >
              <Download className="mr-2 h-4 w-4" /> Download installer
            </a>
          </Button>
          {/* The graphics-card PC's one-time setup (gpu-seat.ts): run it on that PC, not this one. */}
          <Button variant="outline" asChild>
            <a href="/api/public/signal-engine?file=pocket" download="SETUP-OG-AI-HELPER.bat">
              <Download className="mr-2 h-4 w-4" /> Graphics-card PC setup
            </a>
          </Button>
          <Input
            className="w-36 font-mono uppercase"
            placeholder="ABCD-2345"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="button" disabled={!code || ok.isPending} onClick={() => ok.mutate()}>
            {ok.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Approve
          </Button>
        </div>
        {said && (
          <p
            className={`mt-2 text-sm font-semibold ${said.good ? "text-emerald-400" : "text-rose-400"}`}
          >
            {said.text}
          </p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Or send <b>/pc</b> and the code (e.g. /pc 72PL-7AYT) to the Copy Trader B0T.
        </p>
        <p className="mt-3 text-xs text-muted-foreground">
          While the PC's heartbeat is fresh the cloud's timed scans stand aside; if the PC goes
          quiet for 2½ minutes (or the connection is off) the cloud takes over by itself, so the
          signals never stop. In Telegram, send /pc to the Copy Trader B0T for the same controls.
        </p>
        {d?.paired && (
          <button
            type="button"
            className="mt-2 text-xs text-rose-400 underline"
            onClick={() =>
              confirm("Forget every paired PC? They stop getting updates.") && forget.mutate()
            }
          >
            Forget the paired PCs
          </button>
        )}
      </div>
    </div>
  );
}
