// "Connect your OG SIGNAL BOT": the bot opens this page (/copier?link=CODE) and, as soon as the member is signed
// in, it connects by itself (the Boss, 2026-12-10: "opens the website and links as soon as user signs in ... First
// show please wait while we connect"). No code to type and no button in the normal flow. A code typed in by hand
// still needs the Connect button and the safety warning, since that's the only case someone could be handed a code.
import { useEffect, useRef, useState } from "react";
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
  // Auto-connect only the code the bot itself opened the page with, never one typed or pasted in by hand.
  const fromBot = !!initialCode && code === normaliseCode(initialCode);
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

  // The bot opened this page: once we can see the pending request is theirs, connect it by itself (once).
  const autoDone = useRef(false);
  useEffect(() => {
    if (!fromBot || !r || !r.ok) return;
    if (r.mine && r.state === "waiting" && !autoDone.current && !connect.isPending) {
      autoDone.current = true;
      connect.mutate();
    }
  }, [fromBot, r, connect]);

  const waiting = !!(r && r.ok && r.state === "waiting");
  const connecting = fromBot && (req.isLoading || connect.isPending || waiting);

  return (
    <Panel glow="emerald">
      <h2 className="flex items-center gap-2 font-display text-lg font-black uppercase text-foreground">
        <Link2 className="h-5 w-5 text-emerald-400" /> Connect your OG SIGNAL BOT
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {fromBot
          ? "Your bot opened this page. Signed in, it connects by itself in a moment."
          : "Start the bot on your PC and it opens this page and connects by itself. You only need the box below if you're typing a code in by hand."}
      </p>

      {/* Hand-typed codes only: the bot's own code never needs this. */}
      {!fromBot && (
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
      )}

      {connecting && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Please wait while we connect…
        </p>
      )}
      {code && !fromBot && req.isLoading && (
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
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Connected. Starting to copy in a few seconds…
            </p>
          ) : fromBot ? // Waiting state while the auto-connect runs: the "please wait" line above covers it.
          null : (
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
