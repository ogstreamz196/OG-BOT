import { createFileRoute, redirect } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { BotHub } from "@/components/admin/BotHub";

/** Every Telegram bot in one place, and OG Messenger's Bots tab. The server checks who's asking, each time. */
export const Route = createFileRoute("/_authenticated/bots")({
  beforeLoad: () => {
    // Website only, like the Signals Control Room (store rules; native-policy.ts).
    if (typeof window !== "undefined" && Capacitor.isNativePlatform()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Bots | OG B0T Boss" }] }),
  component: () => (
    <main className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-6">
      <h1 className="mb-4 font-display text-2xl font-bold">Bots</h1>
      <BotHub />
    </main>
  ),
});
