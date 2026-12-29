import { useEffect, useState } from "react";
import { Flame, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DangerStamp } from "@/components/welcome/DangerDoor";
import { BirthdayForm } from "@/components/age/AgeDialog";
import { AGE_LATER_KEY, answeredHere, useAge } from "@/hooks/use-age";
import { useSettings } from "@/hooks/use-settings";
import { cn } from "@/lib/utils";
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
 * The choice has the forbidden-channel look; the date of birth that follows stays plain on purpose.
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
      <DialogContent
        className={cn(
          "max-h-[94dvh] max-w-sm overflow-y-auto border p-6",
          picked ? "rounded-2xl border-border bg-[#0b0f24]" : "og-danger-pop rounded-lg",
        )}
      >
        <DialogHeader>
          {!picked && <DangerStamp className="mb-2 sm:mb-2" />}
          <DialogTitle className={picked ? undefined : "text-center text-2xl uppercase"}>
            {picked ? "When's your birthday?" : "Pick your version"}
          </DialogTitle>
          <DialogDescription className={picked ? undefined : "text-center"}>
            {picked
              ? "Your date of birth decides which version you get. We don't keep it, only your age group on this device."
              : "One bites. One behaves. Choose your side."}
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
            <button
              type="button"
              onClick={() => setPicked("adult")}
              className="og-danger__enter flex min-h-20 w-full items-center gap-3 rounded-md px-4 py-3 text-left text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
            >
              <Flame aria-hidden className="h-8 w-8 shrink-0" />
              <span>
                <span className="block font-display text-xl font-black uppercase leading-tight">
                  18+ version
                </span>
                <span className="block text-sm font-medium">Swears at you. No mercy.</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPicked("young")}
              className="flex min-h-16 w-full items-center gap-3 rounded-md border border-white/25 bg-white/5 px-4 py-3 text-left text-foreground hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
            >
              <ShieldCheck aria-hidden className="h-7 w-7 shrink-0" />
              <span>
                <span className="block text-base font-black uppercase leading-tight">
                  Under-18 version
                </span>
                <span className="block text-sm">Same OG B0T, no swearing.</span>
              </span>
            </button>
            <Button variant="ghost" className="min-h-11 w-full" onClick={later}>
              Not now
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
