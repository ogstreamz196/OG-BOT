// OG Signals ↔ Telegram on the Bot page: link Telegram to OG B0T (the same link as Settings), copy on/off,
// and the Copy Trader B0T for lot size, pairs and manual trades.
import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Copy as CopyIcon, Loader2, Send } from "lucide-react";
import { Panel, ToggleTile } from "@/components/signals-app/ui";
import { Button } from "@/components/ui/button";
import { getMyTelegramLinkToken, getMyTelegramStatus } from "@/lib/telegram-admin.functions";
import { UnlinkTelegramButton } from "@/components/profile/UnlinkTelegramButton";

const BOT = "OGStreamzBot";

export function SignalsTelegramPanel({
  copyOn,
  canCopy,
  busy,
  onCopy,
  copyBotLink,
}: {
  copyOn: boolean;
  canCopy: boolean;
  busy?: boolean;
  onCopy: (on: boolean) => void;
  copyBotLink?: string | null;
}) {
  const statusFn = useServerFn(getMyTelegramStatus);
  const tokenFn = useServerFn(getMyTelegramLinkToken);
  const qc = useQueryClient();
  const launched = useRef(false);
  const status = useQuery({
    queryKey: ["my-telegram-status"],
    queryFn: () => statusFn(),
    staleTime: 30_000,
  });
  const linked = status.data?.state === "verified";
  // Fetched first so the button is a real link (phones block pop-ups opened after a wait).
  const token = useQuery({
    queryKey: ["my-telegram-token"],
    queryFn: () => tokenFn(),
    enabled: status.isSuccess && !linked,
    staleTime: Infinity,
  });
  const href = token.data?.token ? `https://t.me/${BOT}?start=${token.data.token}` : undefined;

  useEffect(() => {
    const onFocus = () => {
      if (!launched.current) return;
      launched.current = false;
      qc.invalidateQueries({ queryKey: ["my-telegram-status"] });
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [qc]);

  return (
    <Panel>
      <h2 className="flex items-center gap-2 font-display text-lg font-black uppercase text-foreground">
        <Send className="h-5 w-5 text-emerald-400" /> Telegram
      </h2>
      {status.isLoading ? (
        <p className="text-xs text-muted-foreground">Checking…</p>
      ) : linked ? (
        <p className="flex items-center gap-1 text-xs font-semibold text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" /> Linked to OG B0T
          {status.data?.username ? ` as @${status.data.username}` : ""}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Link Telegram to OG B0T to start and stop your bot and get your trades there.
        </p>
      )}

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {canCopy && (
          <ToggleTile
            label="Copy trades"
            hint={copyOn ? "Your bot opens every new signal" : "No new trades (open ones carry on)"}
            on={copyOn}
            busy={busy}
            onChange={onCopy}
            icon={<CopyIcon className="h-4 w-4" />}
          />
        )}
        {linked ? (
          <Button asChild variant="secondary" className="h-auto min-h-12 w-full">
            <a href={`https://t.me/${BOT}`} target="_blank" rel="noopener noreferrer">
              <Send className="mr-2 h-4 w-4" /> Open OG B0T
            </a>
          </Button>
        ) : (
          <Button asChild className="h-auto min-h-12 w-full" disabled={!href}>
            <a
              href={href ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!href}
              onClick={(e) => {
                if (!href) e.preventDefault();
                else launched.current = true;
              }}
            >
              {href ? (
                <Send className="mr-2 h-4 w-4" />
              ) : (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Link Telegram (tap START)
            </a>
          </Button>
        )}
        {copyBotLink && (
          <Button asChild variant="secondary" className="h-auto min-h-12 w-full whitespace-normal py-2 sm:col-span-2">
            <a href={copyBotLink} target="_blank" rel="noreferrer">
              <Send className="mr-2 h-4 w-4" /> Copy Trader B0T: live status, settings, manual trades
            </a>
          </Button>
        )}
      </div>
      {(linked || status.data?.state === "failed") && <UnlinkTelegramButton className="mt-2" />}
    </Panel>
  );
}
