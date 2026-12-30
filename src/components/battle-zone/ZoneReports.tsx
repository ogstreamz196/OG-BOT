// The Battle Zone report queue (Boss → Battle Zone reports): every report waits here until someone answers it.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { answerZoneReport, listZoneReports } from "@/lib/battle-zone.functions";
import type { ZoneAction, ZoneReport } from "@/lib/battle-zone.server";

const ACTIONS: { action: ZoneAction; label: string; player?: boolean; sure?: string }[] = [
  { action: "keep", label: "Nothing wrong" },
  { action: "remove", label: "Remove message" },
  { action: "suspend", label: "Remove, out for 7 days", player: true },
  {
    action: "ban",
    label: "Ban player",
    player: true,
    sure: "Yes, ban and remove all their messages",
  },
];
const DONE: Record<string, string> = {
  kept: "Nothing wrong",
  removed: "Message removed",
  suspended: "Out for 7 days",
  banned: "Player banned",
};
const HOUR = 3_600_000;

export function waited(at: string, now = Date.now()): string {
  const h = Math.floor((now - Date.parse(at)) / HOUR);
  return h < 1
    ? "under an hour"
    : h === 1
      ? "1 hour"
      : h < 48
        ? `${h} hours`
        : `${Math.floor(h / 24)} days`;
}

export function ZoneReports() {
  const list = useServerFn(listZoneReports);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["zone-reports"],
    queryFn: () => list(),
    refetchInterval: 60_000,
  });
  if (isLoading)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        <Loader2 className="mx-auto h-5 w-5 animate-spin" aria-hidden /> Loading reports…
      </p>
    );
  if (isError)
    return (
      <p role="alert" className="py-10 text-center text-sm">
        Couldn't load the reports.{" "}
        <button type="button" className="min-h-11 underline" onClick={() => void refetch()}>
          Try again
        </button>
      </p>
    );
  if (!data)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Battle Zone isn't switched on yet: its database step hasn't been run.
      </p>
    );
  const open = data.filter((r) => r.status === "open");
  const done = data.filter((r) => r.status !== "open");
  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-display text-xl font-black">Waiting: {open.length}</h2>
        <p className="text-sm text-muted-foreground">
          Answer each one within 24 hours, oldest first.
        </p>
        <ul className="mt-3 space-y-3">
          {open.map((r) => (
            <OpenReport key={r.id} report={r} />
          ))}
        </ul>
      </section>
      {done.length ? (
        <section>
          <h2 className="font-display text-xl font-black">Done lately</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {done.map((r) => (
              <li key={r.id} className="rounded-xl border border-border bg-card/50 p-3">
                <p className="break-words">
                  <b>{r.name}</b>: {r.text}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.reason} · {DONE[r.status] ?? r.status}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function OpenReport({ report }: { report: ZoneReport }) {
  const qc = useQueryClient();
  const answer = useServerFn(answerZoneReport);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<ZoneAction | null>(null);
  const late = Date.now() - Date.parse(report.at) > 24 * HOUR;

  async function pick(a: (typeof ACTIONS)[number]) {
    if (a.sure && sure !== a.action) return setSure(a.action);
    setBusy(true);
    try {
      await answer({ data: { id: report.id, action: a.action } });
      toast.success("Done.");
      await qc.invalidateQueries({ queryKey: ["zone-reports"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      setSure(null);
    }
  }

  return (
    <li
      className={`rounded-2xl border bg-card/70 p-4 ${late ? "border-rose-400/70" : "border-border"}`}
    >
      <p className="text-xs font-bold text-muted-foreground">
        {report.about === "player" ? "Player reported" : "Message reported"} · {report.reason} ·{" "}
        <span className={late ? "text-rose-300" : undefined}>waiting {waited(report.at)}</span> ·{" "}
        {report.showing ? "still showing" : "hidden"}
      </p>
      <p className="mt-2 break-words text-base">
        <b>{report.name}</b>: {report.text}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ACTIONS.filter((a) => !a.player || report.hasPlayer).map((a) => (
          <Button
            key={a.action}
            variant={a.action === "keep" ? "outline" : a.player ? "destructive" : "default"}
            className="min-h-11"
            disabled={busy}
            onClick={() => void pick(a)}
          >
            {sure === a.action ? a.sure : a.label}
          </Button>
        ))}
      </div>
    </li>
  );
}
