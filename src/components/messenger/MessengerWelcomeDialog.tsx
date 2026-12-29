import { useMemo, useState } from "react";
import { ArrowRight, Loader2, Send } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ogBotLogo } from "@/assets/ogbot-logo";
import { noteTap, pickIdeas, readTaps } from "@/lib/ask-ideas";

type Props = {
  open: boolean;
  displayName?: string | null;
  pending?: boolean;
  /** Only where the 0G F0RUM room is open to them. */
  forum?: boolean;
  onAsk: (question: string) => void;
  onForum: () => void;
  onDismiss: () => void;
  onHistory: () => void;
};

/**
 * The first thing people see when they go private (the owner, 2026-12-28): a friendly "Ask me anything" with a few ideas to tap. The question
 * goes to Ask OG B0T, the private chat.
 */
export function MessengerWelcomeDialog({
  open,
  displayName,
  pending,
  forum,
  onAsk,
  onForum,
  onDismiss,
  onHistory,
}: Props) {
  const [question, setQuestion] = useState("");
  // The same ideas for as long as the screen is open.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new pick each time it opens
  const ideas = useMemo(() => pickIdeas(readTaps()), [open]);
  const name = (displayName ?? "").trim().split(/\s+/)[0];
  const ask = (q: string) => {
    const t = q.trim();
    if (t && !pending) onAsk(t);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onDismiss();
      }}
    >
      <DialogContent
        // The phone keyboard must not jump up before they tap the box, or swallow their first tap after closing.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur?.();
        }}
        className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-md gap-4 overflow-y-auto rounded-2xl bg-card px-4 pb-4 pt-5 shadow-2xl sm:p-6"
      >
        <DialogHeader className="items-center !text-center">
          <img
            src={ogBotLogo.large}
            alt=""
            className="mb-1 h-16 w-16 rounded-full object-cover ring-2 ring-primary/50 ring-offset-2 ring-offset-card"
          />
          <DialogTitle className="text-balance text-2xl font-black leading-tight">
            Ask me anything
          </DialogTitle>
          <DialogDescription className="text-pretty text-sm leading-relaxed">
            {name ? `Hi ${name}! ` : "Hi! "}Big or small, I&apos;m happy to help. Type a question or
            tap an idea.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="flex items-end gap-2 rounded-2xl border border-primary/40 bg-background p-2 focus-within:ring-2 focus-within:ring-primary/40"
        >
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                ask(question);
              }
            }}
            rows={2}
            maxLength={2000}
            enterKeyHint="send"
            aria-label="Your question"
            placeholder="What's on your mind?"
            className="min-h-12 flex-1 resize-none bg-transparent px-2 py-1 text-base focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Ask"
            disabled={!question.trim() || pending}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
          >
            {pending ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            ) : (
              <Send className="h-5 w-5" aria-hidden />
            )}
          </button>
        </form>

        <ul aria-label="Ideas to ask" className="grid gap-2">
          {ideas.map((i) => (
            <li key={i.text}>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  noteTap(i.kind);
                  ask(i.text);
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-border bg-background/60 px-3 py-2 text-left text-sm font-medium transition hover:border-primary/60 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
              >
                <span aria-hidden className="text-lg">
                  {i.emoji}
                </span>
                {i.text}
              </button>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between gap-2 text-sm">
          <button
            type="button"
            disabled={pending}
            onClick={onHistory}
            className="min-h-11 px-2 text-muted-foreground hover:text-foreground"
          >
            My past chats
          </button>
          {forum && (
            <button
              type="button"
              disabled={pending}
              onClick={onForum}
              className="inline-flex min-h-11 items-center gap-1 px-2 font-semibold text-primary hover:underline"
            >
              Join the 0G F0RUM <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
