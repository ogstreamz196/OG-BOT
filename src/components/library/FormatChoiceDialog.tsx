import { ArrowRight, Clapperboard, Music4 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * The wizard's last question (the Boss, 2026-12-31: "at the end as a pop up music track or music video. But keep
 * music video crossed and write coming soon"). Music track carries on exactly as before; the music video can't be
 * picked yet. When videos open, give it an onVideo and drop the line-through.
 */
export function FormatChoiceDialog({
  open,
  onOpenChange,
  title,
  onTrack,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  onTrack: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl border-primary/40 bg-card">
        <DialogTitle className="pr-10 font-display text-2xl font-black uppercase leading-tight">
          Track or video?
        </DialogTitle>
        <DialogDescription className="text-sm text-foreground/85">
          Last one. What should OG B0T make
          {title ? (
            <>
              {" "}
              for <span className="font-bold text-foreground">{title}</span>
            </>
          ) : null}
          ?
        </DialogDescription>
        <div className="mt-1 grid gap-3">
          <button
            type="button"
            autoFocus
            onClick={onTrack}
            className="flex min-h-20 items-center gap-4 rounded-2xl border border-primary/60 bg-primary/15 px-4 text-left shadow-glow transition hover:bg-primary/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <Music4 className="h-7 w-7 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black uppercase tracking-wide">Music track</span>
              <span className="block text-xs text-muted-foreground">
                Full song with real vocals and cover art.
              </span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
          </button>
          <button
            type="button"
            disabled
            className="flex min-h-20 cursor-not-allowed items-center gap-4 rounded-2xl border border-dashed border-white/20 bg-background/40 px-4 text-left"
          >
            <Clapperboard className="h-7 w-7 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black uppercase tracking-wide text-muted-foreground line-through decoration-destructive decoration-2">
                Music video
              </span>
              <span className="block text-xs text-muted-foreground">
                OG B0T acts it out, with your characters.
              </span>
            </span>
            <span className="shrink-0 rounded-full border border-amber-300/60 bg-amber-500/15 px-2.5 py-1 text-[0.65rem] font-black uppercase tracking-wider text-amber-300">
              Coming soon
            </span>
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
