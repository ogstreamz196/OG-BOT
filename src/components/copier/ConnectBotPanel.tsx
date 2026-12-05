// "Connect this PC": the OG SIGNAL BOT (from the universal zip) shows a code and opens this page with it;
// the member checks it's their own PC and MT5 account and presses Connect (copier-link.ts has the flow).
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Laptop, Link2, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Panel, StatTile } from "@/components/signals-app/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normaliseCode } from "@/lib/copier-link";
import { approveCopierLinkRequest, getCopierLinkRequest } from "@/lib/copier-keys.functions";

export function ConnectBotPanel({ initialCode }: { initialCode?: string | null }) {
  const view = useServerFn(getCopierLinkRequest);
  const approve = useServerFn(approveCopierLinkRequest);
  const qc = useQueryClient();
  const [typed, setTyped] = useState(initialCode ?? "");
  const code = normaliseCode(typed);
  const req = useQuery({
    queryKey: ["copier-link", code],
    queryFn: () => view({ data: { code: code! } }),
    enabled: !!code,
    // Until the bot has collected its access, so "Connected" shows by itself.
    refetchInterval: (q) => (q.state.data?.ok && q.state.data.state !== "connected" ? 3000 : false),
  });
  const connect = useMutation({
    mutationFn: () => approve({ data: { code: code! } }),
    onSuccess: (r) => {
      if (r.ok) {
        toast.success("Connected. The bot starts copying in a few seconds.");
        qc.invalidateQueries({ queryKey: ["copier-link", code] });
        qc.invalidateQueries({ queryKey: ["my-copier"] });
      } else toast.error(r.message);
    },
    onError: () => toast.error("Couldn't connect just now. Try again."),
  });
  const r = req.data;

  return (
    <Panel glow="emerald">
      <h2 className="flex items-center gap-2 font-display text-lg font-black uppercase text-foreground">
        <Link2 className="h-5 w-5 text-emerald-400" /> Connect your OG SIGNAL BOT
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Start the bot on your PC: it shows a code and opens this page. Press Connect and it links
        itself to your account. No token to copy.
      </p>
      <div className="mt-3 flex gap-2">
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="ABCD-EFGH"
          maxLength={12}
          className="font-mono uppercase tracking-widest"
          aria-label="Code from the bot's window"
        />
      </div>

      {code && req.isLoading && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking the code…
        </p>
      )}
      {r && !r.ok && (
        <p className="mt-3 text-sm text-rose-400">
          {r.reason === "expired"
            ? "That code has run out. The bot shows a new one by itself."
            : "That code isn't right. Check it on the bot's window."}
        </p>
      )}
      {r?.ok && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <StatTile label="PC" value={r.host ?? "Unknown PC"} />
            <StatTile label="MT5 account" value={r.account ?? "–"} />
          </div>
          {r.state === "connected" && r.mine ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Connected. This PC is copying for you.
            </p>
          ) : !r.mine ? (
            <p className="text-sm text-rose-400">
              That code is already connected to another account.
            </p>
          ) : r.state === "approved" ? (
            <p className="flex items-center gap-2 text-sm text-emerald-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Connected. Waiting for the bot to pick it
              up…
            </p>
          ) : (
            <>
              <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-2 text-xs text-amber-300">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                Only connect a bot you just started yourself, on this PC name and MT5 account. Never
                connect a code someone sent you.
              </p>
              <Button
                className="w-full"
                size="lg"
                disabled={connect.isPending}
                onClick={() => connect.mutate()}
              >
                {connect.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Laptop className="mr-2 h-4 w-4" />
                )}
                Connect this PC
              </Button>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
