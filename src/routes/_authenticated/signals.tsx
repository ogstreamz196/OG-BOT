// OG Signals: the live board (see components/signals/SignalsBoard.tsx).
import { createFileRoute } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { ComingBackSoonPage } from "@/components/ComingBackSoon";
import { SignalsBoard } from "@/components/signals/SignalsBoard";

export const Route = createFileRoute("/_authenticated/signals")({
  // Website only: trading signals stay out of the phone apps (store rules): paused, "Coming back soon".
  head: () => ({
    meta: [
      { title: "OG Signals | OG B0T" },
      {
        name: "description",
        content: "Live Bitcoin trade signals, updated in real time.",
      },
      { property: "og:title", content: "OG Signals | OG B0T" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: () =>
    Capacitor.isNativePlatform() ? <ComingBackSoonPage name="OG Signals" /> : <SignalsBoard />,
});
