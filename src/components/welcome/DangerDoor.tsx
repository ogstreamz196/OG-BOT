import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import "./danger.css";

const TAPE = [
  "Enter at your own ego",
  "No manners",
  "No mercy",
  "He bites back",
  "Leave your dignity",
];

/** Red heat and old TV lines behind the top of the landing page. */
export function DangerGlow() {
  return (
    <>
      <span aria-hidden className="og-danger__lines" />
      <span aria-hidden className="og-danger__heat" />
    </>
  );
}

export function DangerStamp({ className }: { className?: string }) {
  return (
    <p className={cn("mb-5 text-center sm:mb-6", className)}>
      <span className="og-danger__stamp text-[0.7rem] font-black uppercase tracking-[0.18em] sm:text-sm">
        <TriangleAlert aria-hidden className="h-4 w-4 text-destructive" />
        Forbidden channel
      </span>
    </p>
  );
}

/**
 * The big red way in, and the warning tape. Ages are left to the version pop-up (VersionDialog) and the plain
 * birthday question.
 */
export function DangerDoor({ onEnter, onTrack }: { onEnter: () => void; onTrack: () => void }) {
  const strip = (
    <span className="flex shrink-0">
      {[...TAPE, ...TAPE].map((t, i) => (
        <span key={i} className="flex items-center gap-3 pr-3">
          <TriangleAlert aria-hidden className="h-4 w-4" />
          {t}
        </span>
      ))}
    </span>
  );
  return (
    <>
      <div className="mx-auto mt-5 flex max-w-md flex-col items-center gap-2 sm:mt-7">
        <button
          type="button"
          onClick={onEnter}
          className="og-danger__enter min-h-14 w-full rounded-md px-5 font-display text-xl font-black uppercase tracking-tight text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 motion-safe:active:scale-[0.98] sm:min-h-16 sm:text-2xl"
        >
          Enter if you dare
        </button>
        <button
          type="button"
          onClick={onTrack}
          className="min-h-11 px-3 text-sm font-bold text-foreground/85 underline decoration-destructive decoration-2 underline-offset-4 hover:text-foreground"
        >
          Or make a diss track first
        </button>
      </div>
      <div
        aria-hidden
        className="og-danger__tape my-5 select-none py-1.5 text-xs font-black uppercase tracking-[0.12em] sm:my-8 sm:text-sm"
      >
        <div>
          {strip}
          {strip}
        </div>
      </div>
    </>
  );
}
