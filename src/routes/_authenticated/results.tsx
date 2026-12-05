// OG Signals: the Results page (see components/signals/ResultsPage.tsx).
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { ResultsPage } from "@/components/signals/ResultsPage";

export const Route = createFileRoute("/_authenticated/results")({
  // Website only: trading stays out of the phone apps (store rules).
  beforeLoad: () => {
    if (typeof window !== "undefined" && Capacitor.isNativePlatform()) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Results | OG Signals" },
      { name: "description", content: "How the OG B0T signals did, and your own copied trades." },
      { property: "og:title", content: "Results | OG Signals" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: ResultsPage,
});
