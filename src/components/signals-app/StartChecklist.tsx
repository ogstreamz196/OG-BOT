// One guided start on the Signals home (the Boss, 2026-12-05, to-do #2): the steps from claiming the
// OG SIGNAL BOT to Telegram, each ticking itself off from the member's own data, with its button.
// Hides itself once everything's done.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getMyCopier } from "@/lib/copier-keys.functions";
import { getMyTelegramStatus } from "@/lib/telegram-admin.functions";
import { ZIP_NAME } from "@/lib/copier-starter";
import { cn } from "@/lib/utils";
import { Panel } from "./ui";

type Step = { title: string; done: boolean; cta: React.ReactNode };

export function StartChecklist() {
  const load = useServerFn(getMyCopier);
  const tg = useServerFn(getMyTelegramStatus);
  const q = useQuery({ queryKey: ["my-copier"], queryFn: () => load(), refetchInterval: 30_000 });
  const t = useQuery({ queryKey: ["my-telegram-status"], queryFn: () => tg(), staleTime: 60_000 });
  if (!q.data) return null;
  const c = q.data.copier;
  const boss = !!q.data.boss;
  const access = boss || c?.state === "active";
  const connected = !!c?.lastSeen;
  const steps: Step[] = [
    {
      title: "Claim the OG SIGNAL BOT",
      done: access,
      cta: (
        <Button asChild size="sm">
          <Link to="/store">Claim</Link>
        </Button>
      ),
    },
    {
      title: "Download it and start it on your PC",
      done: connected,
      cta: (
        <Button asChild size="sm">
          <a href={`/api/public/copier-files/${ZIP_NAME}`} download={ZIP_NAME}>
            Download
          </a>
        </Button>
      ),
    },
    {
      title: "Press Connect when it opens your dashboard",
      done: connected,
      cta: (
        <Button asChild size="sm" variant="secondary">
          <Link to="/copier">Bot page</Link>
        </Button>
      ),
    },
    {
      title: "Bot running and copying",
      done: !!c?.running,
      cta: (
        <Button asChild size="sm" variant="secondary">
          <Link to="/copier">Check</Link>
        </Button>
      ),
    },
    {
      title: "Link Telegram for alerts and controls",
      done: t.data?.state === "verified",
      cta: (
        <Button asChild size="sm" variant="secondary">
          <Link to="/copier">Link</Link>
        </Button>
      ),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <Panel>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-black uppercase text-foreground">Get started</h2>
        <span className="text-xs font-bold text-muted-foreground">
          {doneCount}/{steps.length} done
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li
            key={s.title}
            className={cn(
              "flex items-center gap-3 rounded-xl border p-2.5",
              i === next ? "border-primary/60 bg-primary/10" : "border-border bg-background/40",
            )}
          >
            <span
              className={cn(
                "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black",
                s.done ? "bg-emerald-500 text-black" : "bg-muted text-muted-foreground",
              )}
            >
              {s.done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 text-sm font-semibold",
                s.done ? "text-muted-foreground line-through" : "text-foreground",
              )}
            >
              {s.title}
            </span>
            {!s.done && i === next && s.cta}
          </li>
        ))}
      </ol>
    </Panel>
  );
}
