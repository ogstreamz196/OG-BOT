// Copy OG B0T's trades on your own MT5 account (the Boss, 2026-12-01).
import { createFileRoute } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { ComingBackSoonPage } from "@/components/ComingBackSoon";
import { CopyTradingPage } from "@/components/copier/CopyTradingPage";

export const Route = createFileRoute("/_authenticated/copy")({
  // Website only: copy trading stays out of the phone apps (store rules): paused, "Coming back soon".
  head: () => ({ meta: [{ title: "Copy trading | OG B0T" }] }),
  component: () =>
    Capacitor.isNativePlatform() ? <ComingBackSoonPage name="Copy trading" /> : <CopyTradingPage />,
});
