import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Cpu, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  approveEngine,
  getEngineInstaller,
  getEngineStatus,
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

/** The OG SIGNAL ENGINE on the Boss's PC: where the signals run, pairing, and the stop switch. */
export function PcEnginePanel() {
  const qc = useQueryClient();
  const status = useServerFn(getEngineStatus);
  const approve = useServerFn(approveEngine);
  const stop = useServerFn(setEngineStop);
  const unpair = useServerFn(unpairEngineFn);
  const installer = useServerFn(getEngineInstaller);
  const q = useQuery({ queryKey: ["pc-engine"], queryFn: () => status(), refetchInterval: 15_000 });
  const [code, setCode] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["pc-engine"] });

  const ok = useMutation({
    mutationFn: () => approve({ data: { code } }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Approved. The PC will finish setting up in a few seconds.");
        setCode("");
      } else toast.error("That code isn't waiting (it lasts 15 minutes). Run the installer again.");
      refresh();
    },
  });
  const toggle = useMutation({
    mutationFn: (s: boolean) => stop({ data: { stop: s } }),
    onSuccess: refresh,
  });
  const forget = useMutation({ mutationFn: () => unpair(), onSuccess: refresh });
  const download = async () => {
    const { text } = await installer();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
    a.download = "INSTALL-OG-SIGNAL-ENGINE.bat";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const d = q.data;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card/60 p-4">
        {q.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Cpu
              className={d?.running ? "h-6 w-6 text-emerald-400" : "h-6 w-6 text-muted-foreground"}
            />
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-bold">
                {d?.running
                  ? `Running on your PC${d.beat?.host ? ` (${d.beat.host})` : ""}`
                  : d?.stopped
                    ? "PC engine stopped: the cloud is running the signals"
                    : d?.paired
                      ? "PC engine not answering: the cloud is running the signals"
                      : "Signals run in the cloud (no PC paired yet)"}
              </p>
              <p className="text-xs text-muted-foreground">
                Last heartbeat {ago(d?.beat?.at)}
                {d?.beat?.scan &&
                  ` · scan ${ago(d.beat.scan.at)}${d.beat.scan.ok ? "" : " (failed)"}`}
                {d?.beat?.watch &&
                  ` · watch ${ago(d.beat.watch.at)}${d.beat.watch.ok ? "" : " (failed)"}`}
                {d?.beat?.version && ` · version ${d.beat.version}`}
              </p>
            </div>
            {d?.paired && (
              <Button
                variant={d.stopped ? "default" : "outline"}
                disabled={toggle.isPending}
                onClick={() => toggle.mutate(!d.stopped)}
              >
                {d.stopped ? "Run on PC" : "Stop PC engine"}
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card/60 p-4 text-sm">
        <p className="font-semibold">Set up the PC (once)</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
          <li>On the PC, download the installer below.</li>
          <li>Right-click it and choose Run as administrator. It installs Node.js if needed.</li>
          <li>It shows a code: type it here and tap Approve.</li>
        </ol>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void download()}>
            <Download className="mr-2 h-4 w-4" /> Download installer
          </Button>
          <Input
            className="w-36 font-mono uppercase"
            placeholder="ABCD-2345"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button disabled={!code || ok.isPending} onClick={() => ok.mutate()}>
            Approve
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          While the PC's heartbeat is fresh the cloud's timed scans stand aside; if the PC goes
          quiet for 2½ minutes the cloud takes over by itself, so the signals never stop.
        </p>
        {d?.paired && (
          <button
            type="button"
            className="mt-2 text-xs text-rose-400 underline"
            onClick={() =>
              confirm("Forget the paired PC? It stops getting updates.") && forget.mutate()
            }
          >
            Forget the paired PC
          </button>
        )}
      </div>
    </div>
  );
}
