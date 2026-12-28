import { useState } from "react";
import { MessageSquarePlus, Search, Trash2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { byDay, type PastChat } from "@/lib/og-history";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chats: PastChat[];
  current: string;
  /** He's still answering: wait before leaving the chat. */
  busy: boolean;
  onPick: (chat: PastChat) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
};

/** The side menu with past chats. */
export function OgHistory({
  open,
  onOpenChange,
  chats,
  current,
  busy,
  onPick,
  onNew,
  onDelete,
}: Props) {
  const [find, setFind] = useState("");
  const [sure, setSure] = useState("");
  const q = find.trim().toLowerCase();
  const shown = q
    ? chats.filter((c) =>
        [c.title, ...c.messages.map((m) => m.content)].some((t) => t.toLowerCase().includes(q)),
      )
    : chats;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="flex w-[86vw] max-w-sm flex-col gap-3 bg-card p-4"
      >
        <SheetHeader className="text-left">
          <SheetTitle>Your chats</SheetTitle>
          <SheetDescription>Private to you, on every device you sign in on.</SheetDescription>
        </SheetHeader>
        <button
          type="button"
          disabled={busy}
          onClick={onNew}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition active:scale-95 disabled:opacity-50"
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden /> New chat
        </button>
        {chats.length > 5 && (
          <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              placeholder="Search your chats"
              aria-label="Search your chats"
              className="min-w-0 flex-1 bg-transparent text-base focus:outline-none"
            />
          </label>
        )}
        {busy && (
          <p role="status" className="text-xs text-muted-foreground">
            OG B0T is still answering. One moment.
          </p>
        )}
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          {shown.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {q ? "Nothing found." : "Your chats will show up here."}
            </p>
          )}
          {byDay(shown).map((g) => (
            <section key={g.name} aria-label={g.name} className="mb-3">
              <h3 className="px-2 py-1 text-xs font-bold text-muted-foreground">{g.name}</h3>
              <ul>
                {g.chats.map((c) => (
                  <li
                    key={c.id}
                    className={cn(
                      "flex items-center rounded-xl transition hover:bg-primary/10",
                      c.id === current && "bg-primary/15",
                    )}
                  >
                    <button
                      type="button"
                      disabled={busy}
                      aria-current={c.id === current ? "true" : undefined}
                      onClick={() => onPick(c)}
                      className="min-h-11 min-w-0 flex-1 truncate px-2 text-left text-sm disabled:opacity-60"
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      disabled={busy && c.id === current}
                      aria-label={sure === c.id ? `Yes, delete ${c.title}` : `Delete ${c.title}`}
                      onClick={() => {
                        if (sure !== c.id) return setSure(c.id);
                        setSure("");
                        onDelete(c.id);
                      }}
                      onBlur={() => setSure("")}
                      className={cn(
                        "grid h-11 min-w-11 shrink-0 place-items-center px-2 text-xs font-bold disabled:opacity-40",
                        sure === c.id
                          ? "text-destructive"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {sure === c.id ? "Delete?" : <Trash2 className="h-4 w-4" aria-hidden />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
