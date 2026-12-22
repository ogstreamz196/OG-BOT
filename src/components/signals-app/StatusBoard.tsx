// The Boss's status board (the Boss, 2026-12-13: "Show the following status neatly": the local PC, the local copy
// bot, the GPD Pocket, the RTX 5080, copy trading with the master switch, and the signal engine). One glance, live
// every 10 seconds, on the control room and the signals app's Bot tab for the Boss only. Copy trading's switch is the
// master: off for him is off for every member's copy bot (copy-feed.ts memberSettings), "Only the switch" (the Boss,
// 2026-12-13): members follow the switch, not whether his own bot is connected.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity } from "lucide-react";
import { toast } from "sonner";
import { getEngineStatus } from "@/lib/signal-engine.functions";
import { getTradingSwitches, setTradingSwitch } from "@/lib/trading-switches.functions";
import { Panel, SectionTitle } from "./ui";

type Tone = "good" | "careful" | "bad";
type Row = { label: string; tone: Tone; status: string; detail?: string };

const DOT: Record<Tone, string> = {
  good: "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]",
  careful: "bg-amber-400",
  bad: "bg-rose-500",
};
const TEXT: Record<Tone, string> = { good: "text-emerald-400", careful: "text-amber-400", bad: "text-rose-400" };

function ago(at: string | undefined, now: number): string {
  const t = Date.parse(at ?? "");
  if (!Number.isFinite(t)) return "never";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  return new Date(t).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" });
}
const fresh = (at: string | undefined, now: number, ms: number) => now - Date.parse(at ?? "") < ms;

type Rec = Record<string, unknown>;

export function StatusBoard() {
  const qc = useQueryClient();
  const getEngine = useServerFn(getEngineStatus);
  const getSwitches = useServerFn(getTradingSwitches);
  const setSwitch = useServerFn(setTradingSwitch);
  const eq = useQuery({ queryKey: ["pc-engine"], queryFn: () => getEngine(), refetchInterval: 10_000 });
  const sq = useQuery({ queryKey: ["status-board-switches"], queryFn: () => getSwitches(), refetchInterval: 15_000 });
  const flip = useMutation({
    mutationFn: (on: boolean) => setSwitch({ data: { action: on ? "cs:resume" : "cs:pause" } }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["status-board-switches"] });
      void qc.invalidateQueries({ queryKey: ["boss", "trading-switches"] });
      if (r.ok) toast.success(r.toast);
      else toast(r.toast);
    },
    onError: () => toast.error("Couldn't change it. Try again."),
  });

  const now = Date.now();
  const d = eq.data as Rec | undefined;
  const beat = (d?.beat ?? null) as Rec | null;
  const running = !!d?.running;
  const stopped = !!d?.stopped;
  const laptop = (d?.laptop ?? null) as { online?: boolean; at?: string; host?: string; gpu?: string | null } | null;
  const mt5 = (beat?.mt5 ?? null) as { ok?: boolean; note?: string; server?: string | null; at?: string } | null;
  const pcMt5 = ((beat?.pc as Rec | undefined)?.mt5 ?? null) as { running?: boolean } | null;
  const gpu = (beat?.gpu ?? null) as { ok?: boolean; note?: string; host?: string; ms?: number } | null;
  const scan = (beat?.scan ?? null) as { at?: string; ok?: boolean } | null;
  const host = String(beat?.host ?? "the PC");
  const paused = !!(sq.data as { settings?: { paused?: boolean } } | undefined)?.settings?.paused;
  const copyKnown = !!sq.data;

  const pocketOn = !!laptop?.online || !!gpu?.ok;
  const rows: Row[] = [
    !beat
      ? { label: "Local PC", tone: "bad", status: "Not connected", detail: "No check-in from the engine PC yet" }
      : running
        ? { label: "Local PC", tone: "good", status: "Connected", detail: `${host} · checked in ${ago(String(beat.at), now)}` }
        : { label: "Local PC", tone: "bad", status: "Offline", detail: `${host} · last seen ${ago(String(beat.at), now)}` },
    running && mt5?.ok && pcMt5?.running !== false
      ? { label: "Local copy bot", tone: "good", status: "Connected", detail: `MT5 on ${host}${mt5.server ? ` · ${mt5.server}` : ""}` }
      : {
          label: "Local copy bot",
          tone: running ? "bad" : "careful",
          status: running ? "Not connected" : "Waiting for the PC",
          detail: mt5?.note ?? (pcMt5 && !pcMt5.running ? "MT5 isn't running on the PC" : undefined),
        },
    pocketOn
      ? {
          label: "GPD Pocket",
          tone: "good",
          status: "Online",
          detail: [laptop?.host, gpu?.host ? `reached at ${gpu.host}` : null].filter(Boolean).join(" · ") || undefined,
        }
      : {
          label: "GPD Pocket",
          tone: "careful",
          status: "Offline",
          detail: laptop?.at ? `last seen ${ago(laptop.at, now)}` : "switch it on to help the AI desk",
        },
    gpu?.ok
      ? {
          label: "RTX 5080",
          tone: "good",
          status: "Working",
          detail: `AI answers in ${((gpu.ms ?? 0) / 1000).toFixed(1)}s · takes every analyst while it's free`,
        }
      : laptop?.online && laptop.gpu
        ? { label: "RTX 5080", tone: "careful", status: "Plugged in", detail: gpu?.note ?? "waiting for its AI" }
        : {
            label: "RTX 5080",
            tone: "careful",
            status: pocketOn ? "Not in use" : "Off",
            detail: pocketOn ? (gpu?.note ?? "not plugged in") : "comes on with the GPD Pocket",
          },
    !beat || !running
      ? { label: "Signal engine", tone: "bad", status: "Off", detail: "the PC isn't checking in (the cloud covers the basics)" }
      : stopped
        ? { label: "Signal engine", tone: "careful", status: "Stopped", detail: "stopped from the website" }
        : scan?.ok && fresh(scan.at, now, 3 * 60_000)
          ? { label: "Signal engine", tone: "good", status: "Running", detail: `last scan ${ago(scan.at, now)}` }
          : { label: "Signal engine", tone: "careful", status: "Running, no fresh scan", detail: scan?.at ? `last scan ${ago(scan.at, now)}` : undefined },
  ];

  return (
    <Panel glow={rows.some((r) => r.tone === "bad") || paused ? "rose" : "emerald"}>
      <SectionTitle icon={<Activity className="h-4 w-4 text-emerald-400" />}>Status</SectionTitle>
      <ul className="divide-y divide-border/60">
        {rows.slice(0, 4).map((r) => (
          <li key={r.label} className="flex items-center gap-3 py-2.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[r.tone]}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{r.label}</span>
              {r.detail && <span className="block truncate text-xs text-muted-foreground">{r.detail}</span>}
            </span>
            <span className={`shrink-0 text-sm font-bold ${TEXT[r.tone]}`}>{r.status}</span>
          </li>
        ))}
        <li className="flex items-center gap-3 py-2.5">
          <span
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[!copyKnown ? "careful" : paused ? "bad" : "good"]}`}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">Copy trading · master switch</span>
            <span className="block text-xs text-muted-foreground">
              {paused ? "Off for you and every member's copy bot" : "On for you and every member's copy bot"}
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={!paused}
            aria-label="Copy trading master switch"
            disabled={!copyKnown || flip.isPending}
            onClick={() => flip.mutate(paused)}
            className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-50 ${
              paused ? "border-rose-500/60 bg-rose-500/20" : "border-emerald-500/60 bg-emerald-500/30"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-foreground transition-all ${paused ? "left-0.5" : "left-6"}`}
            />
          </button>
        </li>
        {rows.slice(4).map((r) => (
          <li key={r.label} className="flex items-center gap-3 py-2.5">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[r.tone]}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{r.label}</span>
              {r.detail && <span className="block truncate text-xs text-muted-foreground">{r.detail}</span>}
            </span>
            <span className={`shrink-0 text-sm font-bold ${TEXT[r.tone]}`}>{r.status}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
