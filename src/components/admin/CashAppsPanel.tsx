import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, KeyRound, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listCashApps, makeCashAppKey, removeCashApp } from "@/lib/og-cash-apps.functions";

/** The Boss's list of OGSTREAMZ apps that take O.G CA$H, and their keys (shown once). */
export function CashAppsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listCashApps);
  const make = useServerFn(makeCashAppKey);
  const remove = useServerFn(removeCashApp);
  const apps = useQuery({ queryKey: ["cash-apps"], queryFn: () => list() });
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [cap, setCap] = useState("2000");
  const [back, setBack] = useState("");
  const [shown, setShown] = useState<{ id: string; key: string } | null>(null);

  const create = useMutation({
    mutationFn: (appId: string) =>
      make({
        data: {
          id: appId,
          name: name || appId,
          dailyCap: Number(cap) || undefined,
          returnUrl: back || undefined,
        },
      }),
    onSuccess: (r, appId) => {
      if (!r.ok) return toast.error(r.message);
      setShown({ id: appId, key: r.key });
      setId("");
      setName("");
      qc.invalidateQueries({ queryKey: ["cash-apps"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const drop = useMutation({
    mutationFn: (appId: string) => remove({ data: { id: appId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["cash-apps"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="og-panel min-w-0 space-y-4 rounded-xl border border-border bg-card/60 p-4">
      <p className="text-sm text-muted-foreground">
        Each app gets its own key and calls OG B0T from its own server to check a member's balance,
        take O.G CA$H for an order (never twice for the same order) and refund it. Each app has a
        daily cap; you have no limit. O.G CA$H is never paid out as cash.
      </p>

      {shown && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p className="font-semibold text-amber-300">
            Key for {shown.id}: copy it now, it won't be shown again.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-background/60 px-2 py-1 text-xs">
              {shown.key}
            </code>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard
                  .writeText(shown.key)
                  .then(() => toast.success("Key copied"))
                  .catch(() => toast.error("Couldn't copy it: select the key and copy it by hand"));
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Put it in that app's server secrets as OGCASH_APP_KEY.
          </p>
        </div>
      )}

      <div className="space-y-2">
        {apps.isLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        {apps.data?.length === 0 && (
          <p className="text-sm text-muted-foreground">No apps take O.G CA$H yet.</p>
        )}
        {apps.data?.map((a) => (
          <div
            key={a.id}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/40 px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{a.name}</p>
              <p className="text-xs text-muted-foreground">
                {a.id} · up to {a.dailyCap} O.G CA$H a day
              </p>
              {a.returnUrl && (
                <p className="truncate text-xs text-muted-foreground">Back to {a.returnUrl}</p>
              )}
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={create.isPending}
              onClick={() => {
                setName(a.name);
                setCap(String(a.dailyCap));
                setBack(a.returnUrl ?? "");
                create.mutate(a.id);
              }}
            >
              <KeyRound className="mr-1 h-4 w-4" /> New key
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={drop.isPending}
              onClick={() => confirm(`Stop ${a.name} taking O.G CA$H?`) && drop.mutate(a.id)}
            >
              <Trash2 className="h-4 w-4 text-rose-400" />
            </Button>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <Label htmlFor="cash-app-id">App id</Label>
          <Input
            id="cash-app-id"
            placeholder="squishi"
            value={id}
            onChange={(e) => setId(e.target.value.toLowerCase())}
          />
        </div>
        <div>
          <Label htmlFor="cash-app-name">Name</Label>
          <Input
            id="cash-app-name"
            placeholder="squishi.city"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="cash-app-cap">Daily cap</Label>
          <Input
            id="cash-app-cap"
            type="number"
            min={1}
            value={cap}
            onChange={(e) => setCap(e.target.value)}
          />
        </div>
        <div className="sm:col-span-4">
          <Label htmlFor="cash-app-back">Return page (optional, https)</Label>
          <Input
            id="cash-app-back"
            placeholder="https://squishy.city/grownups"
            value={back}
            onChange={(e) => setBack(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <Button
            className="w-full"
            disabled={!id || create.isPending}
            onClick={() => create.mutate(id)}
          >
            {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Add app
          </Button>
        </div>
      </div>
    </div>
  );
}
