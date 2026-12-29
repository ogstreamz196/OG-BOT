import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Flame, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SAVAGE_PASS_KEY, useAge } from "@/hooks/use-age";
import { SAVAGE_PASS_COST, SAVAGE_PASS_HOURS } from "@/lib/savage-pass";
import { getSavagePass } from "@/lib/savage-pass.functions";

/** Foul Mouth for a day, paid with O.G CA$H (savage-pass.ts). 18+ on the website only. */
export function SavagePassButton({ onDone }: { onDone?: () => void }) {
  const { savage } = useAge();
  const buy = useServerFn(getSavagePass);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!savage) return null;

  async function go() {
    setBusy(true);
    try {
      await buy();
      await qc.invalidateQueries({ queryKey: SAVAGE_PASS_KEY });
      toast.success(`Savage Pass on for ${SAVAGE_PASS_HOURS} hours`);
      onDone?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      void qc.invalidateQueries({ queryKey: ["profile"] });
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" disabled={busy} onClick={() => void go()} className="min-h-11 gap-2">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flame className="h-4 w-4" />}
      Savage Pass: {SAVAGE_PASS_HOURS} hours for {SAVAGE_PASS_COST} O.G CA$H
    </Button>
  );
}
