import { createFileRoute } from "@tanstack/react-router";
import { NotBoss } from "@/components/admin/NotBoss";
import { BossNav } from "@/components/admin/BossNav";
import { ZoneReports } from "@/components/battle-zone/ZoneReports";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { useRole } from "@/hooks/use-role";

export const Route = createFileRoute("/_authenticated/admin/battle-zone")({
  component: BattleZoneReportsPage,
});

function BattleZoneReportsPage() {
  const { isDev, isLoading } = useRole();
  if (isLoading) return null;
  if (!isDev) return <NotBoss />;
  return (
    <DashboardShell title="Battle Zone reports">
      <div className="boss-ui mx-auto w-full min-w-0 max-w-5xl">
        <BossNav />
        <ZoneReports />
      </div>
    </DashboardShell>
  );
}
