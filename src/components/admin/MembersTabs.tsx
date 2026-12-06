import { Link, useRouterState } from "@tanstack/react-router";
import { Bot, Users } from "lucide-react";
import { cn } from "@/lib/utils";

// The two tabs inside the Members section (the Boss, 2026-12-06): the people list, and the accounts with a
// connected OG SIGNAL BOT.
const TABS = [
  { to: "/admin/users", label: "People", icon: Users, exact: true },
  { to: "/admin/users/bots", label: "Bots", icon: Bot, exact: false },
] as const;

export function MembersTabs() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const path = pathname.replace(/\/$/, "") || "/";
  return (
    <nav aria-label="Members" className="flex gap-1 rounded-xl border border-border bg-card/60 p-1">
      {TABS.map(({ to, label, icon: Icon, exact }) => {
        const active = exact ? path === to : path === to || path.startsWith(`${to}/`);
        return (
          <Link
            key={to}
            to={to}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition",
              active
                ? "bg-primary/15 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
