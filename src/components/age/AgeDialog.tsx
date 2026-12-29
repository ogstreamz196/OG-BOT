import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { AGE_CLOSED, AGE_LATER_KEY, ASK_AGE, saveGuestAge, useAge } from "@/hooks/use-age";
import { setGuestAge, setMyAge } from "@/lib/age.functions";
import { guestId } from "@/lib/guest-id";

/** Saves one tap, "18 or over" or "under 18", for whoever is here. Never a date of birth (the Boss, 2026-12-29). */
export function useSaveAge(visitOnly = false) {
  const { guest } = useAge();
  const save = useServerFn(setMyAge);
  const saveGuest = useServerFn(setGuestAge);
  const [busy, setBusy] = useState(false);
  /** True once it's saved. A visitor's under-18 answer with visitOnly is forgotten when they close the tab. */
  async function pick(adult: boolean): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      if (guest) {
        const id = guestId();
        const { record, pass } = await saveGuest({ data: { adult, guestId: id } });
        saveGuestAge(record, pass, id, visitOnly);
      } else {
        const { result } = await save({ data: { adult } });
        await supabase.auth.refreshSession();
        if (result === "locked")
          toast.message("You've already told us. Message us if it's wrong.");
      }
      return true;
    } catch (err) {
      toast.error((err as Error).message || "Couldn't save that. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { pick, busy };
}

/**
 * Asks "18 or over" or "under 18", one tap, on a plain screen (nothing preset).
 * A signed-in member who was never asked sees it once a visit; "Not now" keeps the under-18 version.
 * The phone app is always the under-18 version, so it never asks by itself.
 */
export function AgeDialog({ auto = false }: { auto?: boolean }) {
  const { band, guest, ready, phone } = useAge();
  const { pick, busy } = useSaveAge();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(ASK_AGE, on);
    return () => window.removeEventListener(ASK_AGE, on);
  }, []);
  useEffect(() => {
    if (!auto || !ready || guest || band || phone) return;
    try {
      if (sessionStorage.getItem(AGE_LATER_KEY)) return;
    } catch {
      /* ask */
    }
    setOpen(true);
  }, [auto, ready, guest, band, phone]);

  const close = () => {
    setOpen(false);
    window.dispatchEvent(new Event(AGE_CLOSED));
  };
  const later = () => {
    close();
    try {
      sessionStorage.setItem(AGE_LATER_KEY, "1");
    } catch {
      /* asks again next page */
    }
  };

  return (
    <Dialog open={open && !band} onOpenChange={(o) => !o && later()}>
      <DialogContent className="max-w-sm rounded-2xl border border-border bg-[#0b0f24] p-6">
        <DialogHeader>
          <DialogTitle>Are you 18 or over?</DialogTitle>
          <DialogDescription>
            OG B0T talks to people differently depending on their age. You can't change your answer
            later.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {[true, false].map((adult) => (
            <Button
              key={String(adult)}
              variant="outline"
              disabled={busy}
              className="min-h-12 w-full"
              onClick={() => void pick(adult).then((ok) => ok && close())}
            >
              {adult ? "I'm 18 or over" : "I'm under 18"}
            </Button>
          ))}
          <Button variant="ghost" onClick={later} className="min-h-11 w-full">
            Not now
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
