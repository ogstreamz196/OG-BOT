// The characters gallery on Di55 TRACKZ's front page (the Boss, 2026-12-31): OG B0T's looks and the made-up people
// he disses, one card each. Who's in it is src/content/characters.ts; this file is only how it looks. Tapping a card
// shows the whole persona, and its button opens the song wizard with a story to finish.
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Film } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CHARACTERS, GROUPS, characterPicture, type Character } from "@/content/characters";
import { cn } from "@/lib/utils";

export function CharacterGallery({
  onDiss,
  compact = false,
}: {
  onDiss: (c: Character) => void;
  /** Smaller cards for the members' music page, so their own tracks aren't pushed far down. */
  compact?: boolean;
}) {
  const [group, setGroup] = useState<(typeof GROUPS)[number]["id"]>("all");
  const [open, setOpen] = useState<Character | null>(null);
  // Kept while the window closes, so the words don't vanish during the animation.
  const [last, setLast] = useState<Character | null>(null);
  const rail = useRef<HTMLUListElement>(null);
  const shown = CHARACTERS.filter((c) => group === "all" || c.group === group);
  const picked = open ?? last;

  useEffect(() => {
    rail.current?.scrollTo({ left: 0 });
  }, [group]);

  const slide = (way: 1 | -1) =>
    rail.current?.scrollBy({ left: way * rail.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section
      id="characters"
      aria-labelledby="characters-title"
      className={cn("mx-auto w-full max-w-5xl scroll-mt-6", !compact && "mt-10 sm:mt-14")}
    >
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-destructive">
            Meet the lot
          </p>
          <h2
            id="characters-title"
            className="mt-1 font-display text-[1.7rem] font-black uppercase leading-none tracking-tight sm:text-4xl"
          >
            Who's getting it?
          </h2>
        </div>
        <ClawMarks className="h-14 w-20 shrink-0 rotate-12 sm:hidden" />
        <div className="hidden items-center gap-2 sm:flex">
          <ClawMarks className="mr-4 h-20 w-28 rotate-12" />
          {([-1, 1] as const).map((way) => (
            <button
              key={way}
              type="button"
              onClick={() => slide(way)}
              aria-label={way < 0 ? "Previous characters" : "More characters"}
              className="grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-card/70 transition hover:border-white/40"
            >
              {way < 0 ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 max-w-xl text-sm text-foreground/85">
        Straight out of the videos. Tap one, get the story, then aim it at someone you know.
      </p>

      <div className="-mx-3 mt-4 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            aria-pressed={group === g.id}
            onClick={() => setGroup(g.id)}
            className={cn(
              "min-h-11 shrink-0 rounded-full border px-4 text-xs font-black uppercase tracking-wide transition",
              group === g.id
                ? "border-primary bg-primary text-primary-foreground shadow-glow"
                : "border-white/15 bg-card/60 text-foreground/85 hover:border-white/40",
            )}
          >
            {g.label}
          </button>
        ))}
      </div>

      <ul
        ref={rail}
        className="-mx-3 mt-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 pb-4 pt-1 [scrollbar-width:thin] sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-1"
      >
        {shown.map((c) => (
          <li
            key={c.id}
            className={cn(
              "shrink-0 snap-start",
              compact ? "w-36 sm:w-44" : "w-[72%] max-w-[17rem] sm:w-60",
            )}
          >
            <button
              type="button"
              onClick={() => {
                setLast(c);
                setOpen(c);
              }}
              style={{ "--c": c.color } as React.CSSProperties}
              className="group relative block w-full overflow-hidden rounded-3xl border border-[color-mix(in_oklab,var(--c)_45%,transparent)] bg-black text-left transition duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--c)] focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-[0_14px_44px_-14px_var(--c)]"
            >
              <img
                src={characterPicture(c.id)}
                alt={c.alt}
                width={600}
                height={800}
                loading="lazy"
                decoding="async"
                className="aspect-[3/4] w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105"
              />
              <span aria-hidden className="og-scanlines pointer-events-none absolute inset-0" />
              <span
                className={cn(
                  "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent",
                  compact ? "px-3 pb-3 pt-10" : "px-4 pb-4 pt-16",
                )}
              >
                <span
                  className={cn(
                    "block font-display font-black uppercase",
                    compact ? "text-lg leading-none" : "text-2xl leading-none",
                  )}
                >
                  {c.name}
                </span>
                <span
                  className={cn(
                    "mt-1.5 block font-semibold text-[color-mix(in_oklab,var(--c)_70%,white)]",
                    compact ? "text-xs" : "text-sm",
                  )}
                >
                  {c.hook}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        {picked ? (
          <DialogContent
            style={{ "--c": picked.color } as React.CSSProperties}
            className="max-w-3xl gap-0 rounded-3xl border-[color-mix(in_oklab,var(--c)_55%,transparent)] bg-card p-0 sm:grid-cols-[17rem_minmax(0,1fr)] sm:p-0"
          >
            <div className="relative">
              <img
                src={characterPicture(picked.id)}
                alt={picked.alt}
                width={600}
                height={800}
                className="aspect-[5/4] w-full object-cover object-[center_12%] sm:aspect-auto sm:h-full"
              />
              <span aria-hidden className="og-scanlines pointer-events-none absolute inset-0" />
            </div>
            <div className="p-5 sm:p-7">
              <DialogTitle className="pr-10 font-display text-3xl font-black uppercase leading-none sm:text-4xl">
                {picked.name}
              </DialogTitle>
              <p className="mt-2 font-bold italic text-[color-mix(in_oklab,var(--c)_70%,white)]">
                “{picked.catchphrase}”
              </p>
              <DialogDescription className="mt-3 text-sm leading-relaxed text-foreground/90 sm:text-base">
                {picked.persona}
              </DialogDescription>
              <dl className="mt-4 divide-y divide-white/10 border-y border-white/10 text-sm">
                {picked.facts.map((f) => (
                  <div key={f.label} className="flex gap-3 py-2">
                    <dt className="w-28 shrink-0 font-bold text-muted-foreground">{f.label}</dt>
                    <dd className="min-w-0 font-semibold">{f.text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <Film className="h-4 w-4 shrink-0" aria-hidden />
                {picked.film}
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(null);
                  onDiss(picked);
                }}
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-black uppercase tracking-wide text-primary-foreground shadow-glow transition hover:brightness-110"
              >
                {picked.cta}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </section>
  );
}

/** Four claw marks ripped through the page, beside the gallery's heading. */
function ClawMarks({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 84" className={cn("text-destructive", className)}>
      {[
        "M10 6 C20 30 24 52 20 78 C16 54 12 32 10 6Z",
        "M38 0 C52 28 56 56 48 84 C46 56 42 28 38 0Z",
        "M68 0 C84 28 87 56 78 84 C76 56 73 28 68 0Z",
        "M99 6 C111 30 114 52 107 78 C105 54 102 32 99 6Z",
      ].map((d) => (
        <path key={d} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}
