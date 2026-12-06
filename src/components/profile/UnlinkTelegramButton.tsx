// Unlink this account's Telegram (the Boss, 2026-12-06), so a different Telegram can be linked. Asks once.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { unlinkMyTelegram } from "@/lib/telegram-admin.functions";

export function UnlinkTelegramButton({ className }: { className?: string }) {
  const unlink = useServerFn(unlinkMyTelegram);
  const qc = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await unlink();
      if (!r.ok) throw new Error();
      toast.success("Telegram unlinked. Connect it again with any Telegram account.");
      setAsking(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["my-telegram-status"] }),
        qc.invalidateQueries({ queryKey: ["my-telegram-token"] }),
      ]);
    } catch {
      toast.error("Couldn't unlink. Try again.");
    } finally {
      setBusy(false);
    }
  };
  if (!asking)
    return (
      <Button variant="ghost" size="sm" className={className} onClick={() => setAsking(true)}>
        <Unlink className="mr-2 h-4 w-4" /> Unlink Telegram
      </Button>
    );
  return (
    <div className={className}>
      <p className="text-xs text-muted-foreground">
        Unlink this Telegram from your OG B0T account? You can link this or another one any time.
      </p>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="destructive" disabled={busy} onClick={go}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Yes, unlink
        </Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAsking(false)}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
