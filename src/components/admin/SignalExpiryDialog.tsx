import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { signalKeyAction } from "@/lib/signal-keys.functions";

// The Boss setting an exact OG SIGNAL BOT expiry (the Boss, 2026-12-06: "mod expiry dates same as VIP pro
// subscription and vault pass"), the same lifetime / length / custom-date choices as VipExpiryDialog. Uses
// signalKeyAction setexpiry; the one-PC-one-account lock is unchanged.

// ~10 years ahead, the key cap — the practical "lifetime" for a key, which always carries a date.
const LIFETIME_DAYS = 3650;
type Mode = "lifetime" | "months" | "custom";

function toUkDateInput(d: Date) {
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

/** DD/MM/YYYY (typed) or YYYY-MM-DD; a Date at 23:59:59 local, or null. */
function parseTypedDate(s: string): Date | null {
  const v = s.trim();
  const uk = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const iso = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let day: number, month: number, year: number;
  if (uk) [day, month, year] = [Number(uk[1]), Number(uk[2]), Number(uk[3])];
  else if (iso) [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(year, month - 1, day, 23, 59, 59);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return d;
}

export function formatKeyExpiry(expiresAt: string | null | undefined) {
  if (!expiresAt) return "—";
  const d = new Date(expiresAt);
  // A date far out reads as Lifetime.
  if (d.getTime() - Date.now() > (LIFETIME_DAYS - 30) * 86_400_000) return "Lifetime";
  return `Until ${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
}

export function SignalExpiryDialog({
  open,
  onOpenChange,
  keyId,
  who,
  currentExpiry,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  keyId: string;
  who: string;
  currentExpiry?: string | null;
  onSaved?: () => void;
}) {
  const qc = useQueryClient();
  const act = useServerFn(signalKeyAction);
  const [mode, setMode] = useState<Mode>("months");
  const [months, setMonths] = useState("12");
  const [custom, setCustom] = useState("");

  useEffect(() => {
    if (!open) return;
    if (currentExpiry) {
      setMode("custom");
      setCustom(toUkDateInput(new Date(currentExpiry)));
    } else setMode("months");
  }, [open, currentExpiry]);

  const mut = useMutation({
    mutationFn: async () => {
      let when: Date;
      if (mode === "lifetime") {
        when = new Date(Date.now() + LIFETIME_DAYS * 86_400_000);
      } else if (mode === "months") {
        when = new Date();
        when.setMonth(when.getMonth() + Number(months));
      } else {
        const d = parseTypedDate(custom);
        if (!d) throw new Error("Type the date as DD/MM/YYYY");
        if (d.getTime() <= Date.now()) throw new Error("Date must be in the future");
        when = d;
      }
      const r = await act({ data: { id: keyId, action: "setexpiry", at: when.toISOString() } });
      if (!r.ok) throw new Error(r.message);
      return r;
    },
    onSuccess: (r) => {
      toast.success(r.message);
      qc.invalidateQueries({ queryKey: ["boss", "signal-keys"] });
      onSaved?.();
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-coin" /> Bot access expiry
          </DialogTitle>
          <DialogDescription>
            {who} · currently {formatKeyExpiry(currentExpiry)}
          </DialogDescription>
        </DialogHeader>

        <RadioGroup value={mode} onValueChange={(v) => setMode(v as Mode)} className="gap-3">
          <label className="flex items-center gap-3 rounded-lg border border-border p-3">
            <RadioGroupItem value="lifetime" />
            <span className="text-sm font-medium">Lifetime</span>
          </label>
          <label className="flex items-center gap-3 rounded-lg border border-border p-3">
            <RadioGroupItem value="months" />
            <span className="text-sm font-medium">Length</span>
            <Select
              value={months}
              onValueChange={(v) => {
                setMonths(v);
                setMode("months");
              }}
            >
              <SelectTrigger className="ml-auto h-8 w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 month</SelectItem>
                <SelectItem value="3">3 months</SelectItem>
                <SelectItem value="6">6 months</SelectItem>
                <SelectItem value="12">12 months</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="flex items-center gap-3 rounded-lg border border-border p-3">
            <RadioGroupItem value="custom" />
            <span className="shrink-0 text-sm font-medium">Custom date</span>
            <Input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="DD/MM/YYYY"
              maxLength={10}
              className="ml-auto h-8 w-36 text-center"
              value={custom}
              onFocus={() => setMode("custom")}
              onChange={(e) => {
                const raw = e.target.value;
                const deleting = raw.length < custom.length;
                if (deleting || /[^\d/]/.test(raw) || raw.includes("-")) {
                  setCustom(raw);
                } else {
                  const d = raw.replace(/\D/g, "").slice(0, 8);
                  let out = d.slice(0, 2);
                  if (d.length >= 2) out += "/" + d.slice(2, 4);
                  if (d.length >= 4) out += "/" + d.slice(4);
                  setCustom(out);
                }
                setMode("custom");
              }}
            />
          </label>
        </RadioGroup>
        <Label className="sr-only">Bot expiry</Label>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => mut.mutate()} disabled={mut.isPending}>
            {mut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
