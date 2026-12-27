import { daysLeftText } from "@/lib/days-left";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, CalendarClock, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listSignalKeys, signalKeyAction } from "@/lib/signal-keys.functions";
import type { BossKeyRow } from "@/lib/copier-keys.server";
import { SignalExpiryDialog, formatKeyExpiry } from "./SignalExpiryDialog";

// The Boss's members with a connected OG SIGNAL BOT (the Boss, 2026-12-06: "a new tab in members section
// showing user accounts with connected bot and ability to mod expiry dates same as VIP PRO and Vault").
// Reuses the signal-key list; expiry is edited by date (SignalExpiryDialog), like PRO and the Vault pass.

const KEY = ["boss", "signal-keys"] as const;

const connected = (r: BossKeyRow) => !!r.account && (r.running || !!r.lastSeen);

function statusText(r: BossKeyRow) {
  if (r.running) return { text: "● Connected", tone: "text-emerald-400" };
  if (r.lastSeen) return { text: "Not running", tone: "text-amber-400" };
  return { text: "Never started", tone: "text-muted-foreground" };
}

export function BotMembersPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listSignalKeys);
  const act = useServerFn(signalKeyAction);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<BossKeyRow | null>(null);
  const query = useQuery({ queryKey: KEY, queryFn: () => list(), refetchInterval: 30_000 });

  const done = (r: { ok: boolean; message: string }) => {
    if (r.ok) toast.success(r.message);
    else toast.error(r.message);
    qc.invalidateQueries({ queryKey: KEY });
  };
  const action = useMutation({
    mutationFn: (v: { id: string; action: "extend" | "off" | "on"; days?: number }) =>
      act({ data: v }),
    onSuccess: done,
    onError: () => toast.error("Couldn't do that. Try again."),
  });
  const busy = action.isPending;

  const rows = useMemo(() => {
    const all = (query.data?.rows ?? []).filter(connected);
    const needle = q.trim().toLowerCase();
    const matched = needle
      ? all.filter((r) =>
          [r.account?.label, r.name, r.mt5].some((x) => x?.toLowerCase().includes(needle)),
        )
      : all;
    return matched;
  }, [query.data, q]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-card/60 px-3 py-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or MT5 account"
          className="h-8 border-0 bg-transparent px-0 focus-visible:ring-0"
          aria-label="Search bot members"
        />
      </div>

      {query.isError ? (
        <p className="text-sm text-rose-400">
          Couldn&apos;t load bot members. Refresh to try again.
        </p>
      ) : query.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-card/60 p-4 text-sm text-muted-foreground">
          No connected bots yet. A member shows here once their OG SIGNAL BOT has checked in.
        </p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const st = statusText(r);
            return (
              <li key={r.id} className="rounded-xl border border-white/10 bg-card/60 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-foreground">
                    <Bot className="h-4 w-4 text-coin" /> {r.account?.label ?? r.name}
                  </span>
                  <span className={`text-xs ${st.tone}`}>{st.text}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.state === "off"
                    ? "Switched off"
                    : r.state === "expired"
                      ? "Ran out"
                      : daysLeftText(r.daysLeft)}
                  {" · "}
                  {formatKeyExpiry(r.expiresAt)}
                  {r.mt5 ? ` · MT5 ${r.mt5}` : ""}
                  {r.balance != null ? ` · balance ${r.balance.toFixed(2)}` : ""}
                  {r.paused ? " · paused by them" : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Button size="sm" onClick={() => setEdit(r)} disabled={busy}>
                    <CalendarClock className="mr-1 h-3.5 w-3.5" /> Edit expiry
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => action.mutate({ id: r.id, action: "extend", days: 30 })}
                  >
                    +30 days
                  </Button>
                  {r.state === "off" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => action.mutate({ id: r.id, action: "on" })}
                    >
                      Switch on
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => action.mutate({ id: r.id, action: "off" })}
                    >
                      Switch off
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {edit && (
        <SignalExpiryDialog
          open={!!edit}
          onOpenChange={(o) => !o && setEdit(null)}
          keyId={edit.id}
          who={edit.account?.label ?? edit.name}
          currentExpiry={edit.expiresAt}
          onSaved={() => setEdit(null)}
        />
      )}
    </div>
  );
}
