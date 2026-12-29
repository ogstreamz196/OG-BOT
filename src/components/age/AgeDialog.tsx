import { useEffect, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { AGE_CLOSED, AGE_LATER_KEY, ASK_AGE, saveGuestAge, useAge } from "@/hooks/use-age";
import { cleanBirthday, type AgeRecord } from "@/lib/age-mode";
import { setGuestAge, setMyAge } from "@/lib/age.functions";
import { guestId } from "@/lib/guest-id";

const FIELDS = [
  { key: "d", label: "Day", max: 2, hint: "DD", auto: "bday-day" },
  { key: "m", label: "Month", max: 2, hint: "MM", auto: "bday-month" },
  { key: "y", label: "Year", max: 4, hint: "YYYY", auto: "bday-year" },
] as const;

/** Day, month and year. Saves the age group for whoever is here and forgets the date. */
export function BirthdayForm({
  onSaved,
  onLater,
  visitOnly = false,
}: {
  /** The visitor's group; null for a member (it's on their account). */
  onSaved: (record: AgeRecord | null) => void;
  onLater: () => void;
  /** A visitor's under-18 answer is forgotten when they close the tab. */
  visitOnly?: boolean;
}) {
  const { guest } = useAge();
  const save = useServerFn(setMyAge);
  const saveGuest = useServerFn(setGuestAge);
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState({ d: "", m: "", y: "" });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const b = cleanBirthday(Number(v.y), Number(v.m), Number(v.d));
    if (!b) return void toast.error("That date doesn't look right.");
    setBusy(true);
    try {
      if (guest) {
        const id = guestId();
        const { record, pass } = await saveGuest({ data: { ...b, guestId: id } });
        saveGuestAge(record, pass, id, visitOnly);
        onSaved(record);
      } else {
        const { result } = await save({ data: b });
        await supabase.auth.refreshSession();
        if (result === "locked")
          toast.message("Your date of birth is already set. Message us if it's wrong.");
        onSaved(null);
      }
    } catch (err) {
      toast.error((err as Error).message || "Couldn't save that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {FIELDS.map((f) => (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={`og-dob-${f.key}`}>{f.label}</Label>
            <Input
              id={`og-dob-${f.key}`}
              inputMode="numeric"
              autoComplete={f.auto}
              placeholder={f.hint}
              maxLength={f.max}
              required
              value={v[f.key]}
              onChange={(e) =>
                setV((cur) => ({ ...cur, [f.key]: e.target.value.replace(/\D/g, "") }))
              }
              className="min-h-11 text-center text-base"
            />
          </div>
        ))}
      </div>
      <Button type="submit" disabled={busy} className="min-h-11 w-full">
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Continue
      </Button>
      <Button type="button" variant="ghost" onClick={onLater} className="min-h-11 w-full">
        Not now
      </Button>
    </form>
  );
}

/**
 * Asks a date of birth on a neutral screen (Google's words: nothing preset, no hint at which age opens what).
 * A signed-in member who was never asked sees it once a visit; "Not now" keeps the under-18 version.
 */
export function AgeDialog({ auto = false }: { auto?: boolean }) {
  const { band, guest, ready } = useAge();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(ASK_AGE, on);
    return () => window.removeEventListener(ASK_AGE, on);
  }, []);
  useEffect(() => {
    if (!auto || !ready || guest || band) return;
    try {
      if (sessionStorage.getItem(AGE_LATER_KEY)) return;
    } catch {
      /* ask */
    }
    setOpen(true);
  }, [auto, ready, guest, band]);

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
          <DialogTitle>When's your birthday?</DialogTitle>
          <DialogDescription>
            OG B0T talks to people differently depending on their age. We don't keep your date of
            birth, only your age group, and you can't change it later.
          </DialogDescription>
        </DialogHeader>
        <BirthdayForm onSaved={close} onLater={later} />
      </DialogContent>
    </Dialog>
  );
}
