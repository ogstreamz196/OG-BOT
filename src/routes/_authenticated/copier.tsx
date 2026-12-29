// A member's own copier: access, whether it's running, and their pause.
import { createFileRoute } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { ComingBackSoonPage } from "@/components/ComingBackSoon";
import { MyCopierPage } from "@/components/copier/MyCopierPage";

export const Route = createFileRoute("/_authenticated/copier")({
  // Website only: copy trading stays out of the phone apps (store rules): paused, "Coming back soon".
  // ?link=CODE: the OG SIGNAL BOT opened this page to be connected (ConnectBotPanel).
  validateSearch: (s: Record<string, unknown>): { link?: string } =>
    typeof s.link === "string" && s.link.length <= 20 ? { link: s.link } : {},
  head: () => ({ meta: [{ title: "OG SIGNAL BOT | OG B0T" }] }),
  component: () =>
    Capacitor.isNativePlatform() ? <ComingBackSoonPage name="OG SIGNAL BOT" /> : <MyCopierPage />,
});
