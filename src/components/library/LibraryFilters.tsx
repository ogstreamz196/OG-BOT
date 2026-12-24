import { useRef } from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type LibraryFilterMode = "all" | "unlocked" | "locked" | "styles";

function CountBadge({ count, active }: { count: number; active: boolean }) {
  return (
    <span
      className={cn(
        "ml-0.5 inline-flex min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[0.7rem] font-black tabular-nums",
        active ? "bg-black/25 text-primary-foreground" : "bg-primary/15 text-primary",
      )}
    >
      {count}
    </span>
  );
}

export function LibraryFilters({
  mode,
  onModeChange,
  styles,
  selectedStyle,
  onStyleChange,
  allCount,
  unlockedCount,
  lockedCount,
  hideAll = false,
}: {
  mode: LibraryFilterMode;
  onModeChange: (mode: LibraryFilterMode) => void;
  styles: string[];
  selectedStyle: string | null;
  onStyleChange: (style: string | null) => void;
  /** Item counts shown as badges next to All / Unlocked. */
  allCount?: number;
  unlockedCount?: number;
  lockedCount?: number;
  /** Community separates full and locked tracks instead of showing a combined All tab. */
  hideAll?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  // Always show the list from its first track after switching filters.
  const changeMode = (next: LibraryFilterMode) => {
    onModeChange(next);
    requestAnimationFrame(() =>
      rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  // Filters only help once there is something to filter — keep new creators' view clean.
  if (typeof allCount === "number" && allCount < 3) return null;
  return (
    <div
      ref={rootRef}
      aria-label="Filter tracks"
      role="group"
      className="flex min-w-0 scroll-mt-24 flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-card/70 p-2 shadow-card"
    >
      <span className="w-full text-xs font-bold uppercase tracking-wider text-muted-foreground sm:w-auto sm:px-1">
        Show
      </span>
      {!hideAll && (
        <Button
          type="button"
          variant={mode === "all" ? "default" : "ghost"}
          size="sm"
          aria-pressed={mode === "all"}
          onClick={() => changeMode("all")}
          className="h-auto min-h-[44px] min-w-[44px] max-w-full flex-wrap justify-center gap-1 whitespace-normal rounded-lg px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground"
        >
          All
          {typeof allCount === "number" && (
            <CountBadge count={allCount} active={mode === "all"} />
          )}
        </Button>
      )}
      <Button
        type="button"
        variant={mode === "unlocked" ? "default" : "ghost"}
        size="sm"
        aria-pressed={mode === "unlocked"}
        onClick={() => changeMode("unlocked")}
        className="h-auto min-h-[44px] min-w-[44px] max-w-full flex-wrap justify-center gap-1 whitespace-normal rounded-lg px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground"
        title="Full songs you can play right through"
      >
        Full songs
        {typeof unlockedCount === "number" && (
          <CountBadge count={unlockedCount} active={mode === "unlocked"} />
        )}
      </Button>
      {hideAll && (
        <Button
          type="button"
          variant={mode === "locked" ? "default" : "ghost"}
          size="sm"
          aria-pressed={mode === "locked"}
          onClick={() => changeMode("locked")}
          className="h-auto min-h-[44px] min-w-[44px] max-w-full flex-wrap justify-center gap-1 whitespace-normal rounded-lg px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground"
          title="Tracks that still need unlocking"
        >
          Locked
          {typeof lockedCount === "number" && (
            <CountBadge count={lockedCount} active={mode === "locked"} />
          )}
        </Button>
      )}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={mode === "styles" ? "default" : "ghost"}
            size="sm"
            aria-pressed={mode === "styles"}
            className="h-auto min-h-[44px] min-w-[44px] max-w-full flex-wrap justify-center gap-1 whitespace-normal rounded-lg px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{selectedStyle || "By style"}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 max-w-[calc(100vw-1.5rem)] border-primary/30 p-2 shadow-card">
          <p className="px-2 pb-2 text-xs font-bold uppercase text-muted-foreground">
            Choose a style
          </p>
          <div className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height)-3rem))] space-y-1 overflow-y-auto p-1">
            {styles.map((style) => (
              <Button
                key={style}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onStyleChange(style);
                  onModeChange("styles");
                }}
                className={cn(
                  "h-auto min-h-[44px] w-full min-w-0 justify-between gap-2 whitespace-normal rounded-lg px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-foreground",
                  selectedStyle === style && "bg-primary/10 text-primary",
                )}
              >
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">{style}</span>
                {selectedStyle === style && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
              </Button>
            ))}
            {styles.length === 0 && (
              <p className="px-2 py-3 text-sm text-muted-foreground">No styles available yet.</p>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
