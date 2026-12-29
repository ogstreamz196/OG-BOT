import { Lock, Swords } from "lucide-react";
import { SIDES, sideLabel, type MessengerMode } from "@/lib/messenger-mode-labels";

/** 0G F0RUM | Private: always the top strip of the messenger, so it never moves when you switch. */
export function SideToggle({
  mode,
  onPick,
}: {
  mode: MessengerMode;
  onPick: (next: MessengerMode) => void;
}) {
  return (
    <div className="shrink-0 border-b border-border/60 bg-card/90 px-2.5 py-1.5 sm:px-4">
      <div
        role="group"
        aria-label="Who sees your chat"
        className="mx-auto grid max-w-md grid-cols-2 gap-1 rounded-full border border-border bg-background/70 p-1"
      >
        {SIDES.map((side) => {
          const on = side === mode;
          const Icon = side === "community" ? Swords : Lock;
          return (
            <button
              key={side}
              type="button"
              aria-pressed={on}
              onClick={() => !on && onPick(side)}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground ${
                on
                  ? "bg-primary text-primary-foreground shadow-card"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {sideLabel(side)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
