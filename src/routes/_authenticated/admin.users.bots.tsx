import { createFileRoute } from "@tanstack/react-router";
import { NotBoss } from "@/components/admin/NotBoss";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { BossNav } from "@/components/admin/BossNav";
import { MembersTabs } from "@/components/admin/MembersTabs";
import { BotMembersPanel } from "@/components/admin/BotMembersPanel";
import { useRole } from "@/hooks/use-role";

// Members → Bots (the Boss, 2026-12-06): the accounts with a connected OG SIGNAL BOT and their expiry,
// edited like PRO and the Vault pass.
export const Route = createFileRoute("/_authenticated/admin/users/bots")({
  component: BotMembersRoute,
});

function BotMembersRoute() {
  const { isAdmin, isLoading } = useRole();
  if (!isLoading && !isAdmin) return <NotBoss />;
  return (
    <TooltipProvider delayDuration={200}>
      <DashboardShell title="Members">
        <div className="boss-ui mx-auto max-w-7xl space-y-5">
          <BossNav />
          <MembersTabs />
          <div>
            <h2 className="text-sm font-black uppercase tracking-[0.14em] text-foreground">
              OG SIGNAL BOT members
            </h2>
            <p className="mb-3 text-xs text-muted-foreground">
              Accounts with a connected bot. Edit a member&apos;s access expiry the same way as PRO
              and the Vault pass.
            </p>
            <BotMembersPanel />
          </div>
        </div>
      </DashboardShell>
    </TooltipProvider>
  );
}
