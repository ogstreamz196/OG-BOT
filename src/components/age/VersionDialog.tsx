import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BirthdayForm } from "@/components/age/AgeDialog";
import { AGE_LATER_KEY, answeredHere, useAge } from "@/hooks/use-age";
import { useSettings } from "@/hooks/use-settings";
import { currentSubApp } from "@/sub-apps/current";
import { fromChildrensApp, versionPopupPage } from "@/lib/version-popup";

function FreeCash() {
  const { data: settings } = useSettings();
  return (
    <p className="rounded-xl border border-primary/40 bg-primary/10 p-3 text-sm">
      Sign up and get{" "}
      <span className="font-bold text-coin">{settings?.signup_credits ?? 20} O.G CA$H free</span>.
    </p>
  );
}

/**
 * A new visitor picks the 18+ or under-18 version, then gives a date of birth, which is what decides. Opens in the
 * browser after the page is up, so search engines still read the page. The phone app never shows it.
 */
export function VersionDialog({ pathname }: { pathname: string }) {
  const { band, guest, ready, phone } = useAge();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<"adult" | "young" | null>(null);
  const [free, setFree] = useState(false);

  useEffect(() => {
    if (!ready || !guest || phone || band || !versionPopupPage(pathname)) return;
    try {
      if (window.self !== window.top || currentSubApp()) return;
      if (answeredHere() || sessionStorage.getItem(AGE_LATER_KEY)) return;
    } catch {
      return; // storage is off: it would come back on every page
    }
    setFree(fromChildrensApp(document.referrer));
    setOpen(true);
  }, [ready, guest, phone, band, pathname]);

  const later = () => {
    setOpen(false);
    setPicked(null);
    try {
      sessionStorage.setItem(AGE_LATER_KEY, "1");
    } catch {
      /* asks again next page */
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && later()}>
      <DialogContent className="max-h-[94dvh] max-w-sm overflow-y-auto rounded-2xl border border-border bg-[#0b0f24] p-6">
        <DialogHeader>
          <DialogTitle>{picked ? "When's your birthday?" : "Pick your version"}</DialogTitle>
          <DialogDescription>
            {picked
              ? "Your date of birth decides which version you get. We don't keep it, only your age group on this device."
              : "OG B0T has an 18+ version that swears, and an under-18 version that doesn't."}
          </DialogDescription>
        </DialogHeader>
        {picked ? (
          <BirthdayForm
            visitOnly
            onLater={later}
            onSaved={(record) => {
              setOpen(false);
              if (record && "adult" in record) toast.success("You're in the 18+ version.");
              else toast.success("You're in the under-18 version. No swearing here.");
            }}
          />
        ) : (
          <div className="space-y-3">
            {free && <FreeCash />}
            <Button className="min-h-12 w-full" onClick={() => setPicked("adult")}>
              18+ version
            </Button>
            <Button
              variant="outline"
              className="min-h-12 w-full"
              onClick={() => setPicked("young")}
            >
              Under-18 version
            </Button>
            <Button variant="ghost" className="min-h-11 w-full" onClick={later}>
              Not now
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
