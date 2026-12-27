import { Link } from "@tanstack/react-router";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingsCard } from "@/components/settings/SettingsCard";

/** A part of OG B0T that's paused in the phone app for now (native-policy.ts). */
export function ComingBackSoonPage({ name }: { name: string }) {
  return (
    <main className="mx-auto grid min-h-[60dvh] max-w-sm place-items-center px-4 text-center">
      <div className="space-y-3">
        <Clock className="mx-auto h-10 w-10 text-coin" aria-hidden />
        <h1 className="font-display text-2xl font-black">Coming back soon</h1>
        <p className="text-muted-foreground">{name} is taking a break in the app.</p>
        <Button asChild className="min-h-11">
          <Link to="/">Back to home</Link>
        </Button>
      </div>
    </main>
  );
}

export function ComingBackSoonCard() {
  return (
    <SettingsCard
      icon={<Clock className="h-5 w-5 text-coin" />}
      title="Coming back soon"
      hint="These are taking a break in the app."
      tone="gold"
    >
      {["Telegram", "OG Signals"].map((name) => (
        <div key={name} className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold">{name}</span>
          <span className="rounded-full border border-coin/40 bg-coin/10 px-2.5 py-1 text-xs font-bold text-coin">
            Coming back soon
          </span>
        </div>
      ))}
    </SettingsCard>
  );
}
