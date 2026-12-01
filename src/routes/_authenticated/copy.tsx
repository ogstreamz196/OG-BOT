// Copy OG B0T's trades on your own MT5 account (the Boss, 2026-12-01).
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { CopyTradingPage } from "@/components/copier/CopyTradingPage";

export const Route = createFileRoute("/_authenticated/copy")({
  // Website only: copy trading stays out of the phone apps (store rules).
  beforeLoad: () => {
    if (typeof window !== "undefined" && Capacitor.isNativePlatform()) throw redirect({ to: "/" });
  },
  head: () => ({ meta: [{ title: "Copy trading | OG B0T" }] }),
  component: CopyTradingPage,
});
