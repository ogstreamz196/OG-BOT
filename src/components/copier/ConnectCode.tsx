// The member's copy bot code (the Boss, 2026-12-06: "the copy bot code from the website which is displayed
// in the header inside signals app and inside store inside the signal card and inside menu"). They read it
// here and type it into the bot's window on first run; the bot swaps it for its token. "chip" is the small
// header form, "card" is the full one for the Store and the menu. Reads the shared "my-connect-code" query
// so every place shows the same code.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { getMyConnectCode, refreshMyConnectCode } from "@/lib/copier-keys.functions";

function useConnectCode() {
  const load = useServerFn(getMyConnectCode);
  const fresh = useServerFn(refreshMyConnectCode);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["my-connect-code"],
    queryFn: () => load(),
    staleTime: 60_000,
  });
  const renew = useMutation({
    mutationFn: () => fresh(),
    onSuccess: (data) => data && qc.setQueryData(["my-connect-code"], data),
  });
  return { code: q.data?.code ?? null, loading: q.isLoading, renew };
}

function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) => {
    try {
      void navigator.clipboard?.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: the code is on screen to read */
    }
  };
  return { copied, copy };
}

/** The small code in the header. Tap to copy. */
export function ConnectCodeChip() {
  const { code, loading } = useConnectCode();
  const { copied, copy } = useCopied();
  if (loading || !code) return null;
  return (
    <button
      type="button"
      onClick={() => copy(code)}
      title="Your copy bot code — type it into the bot"
      className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-card/60 px-2.5 py-1.5 font-mono text-xs font-black tracking-widest text-coin hover:border-primary/60 sm:flex"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-emerald-400" />
      ) : (
        <KeyRound className="h-3.5 w-3.5" />
      )}
      {code}
    </button>
  );
}

/** The full code card for the Store and the menu. */
export function ConnectCodeCard({ className }: { className?: string }) {
  const { code, loading, renew } = useConnectCode();
  const { copied, copy } = useCopied();
  return (
    <div className={cn("rounded-2xl border border-primary/30 bg-card/60 p-4", className)}>
      <p className="flex items-center gap-2 text-sm font-bold uppercase text-foreground">
        <KeyRound className="h-4 w-4 text-coin" /> Your copy bot code
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Type this into the OG SIGNAL BOT when it asks, to connect it to your account.
      </p>
      <div className="mt-3 flex items-center gap-2">
        <span className="flex-1 rounded-xl border border-white/10 bg-background/60 px-3 py-2 text-center font-mono text-xl font-black tracking-[0.3em] text-coin">
          {loading ? "····-····" : (code ?? "····-····")}
        </span>
        <button
          type="button"
          disabled={!code}
          onClick={() => code && copy(code)}
          aria-label="Copy the code"
          className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
      <button
        type="button"
        onClick={() => renew.mutate()}
        disabled={renew.isPending}
        className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
      >
        {renew.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        New code
      </button>
    </div>
  );
}
