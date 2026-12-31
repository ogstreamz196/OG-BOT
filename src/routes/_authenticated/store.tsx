import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import { CoinStore } from "@/components/store/CoinStore";
import { Paywall } from "@/components/revenuecat/Paywall";
import { AppStoreView } from "@/components/store/AppStoreView";
import { SignalsStore } from "@/components/store/SignalsStore";
import { isStoreView } from "@/lib/store-view";
import { useSubApp } from "@/sub-apps/current";

export const Route = createFileRoute("/_authenticated/store")({
  validateSearch: (search: Record<string, unknown>): { edit?: 1 } => ({
    edit: search.edit === "1" || search.edit === 1 || search.edit === true ? 1 : undefined,
  }),
  component: StorePage,
  head: () => ({
    meta: [
      { title: "OG Store — O.G CA$H, PRO & Loot | AI Songs & Diss Tracks" },
      {
        name: "description",
        content:
          "Shop limited items, buy O.G CA$H, unlock PRO perks, and review purchases in the OG B0T Store.",
      },
      { property: "og:title", content: "OG Store — O.G CA$H, PRO & Loot | AI Songs & Diss Tracks" },
      {
        property: "og:description",
        content:
          "Shop limited items, buy O.G CA$H, unlock PRO perks, and review purchases in the OG B0T Store.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function StorePage() {
  const search = Route.useSearch();
  const app = useSubApp();
  // The phone app must offer subscriptions through Google Play / App Store
  // billing, so the RevenueCat paywall replaces the card plans inside the VIP
  // section there. The website keeps its own card checkout untouched.
  const [native, setNative] = useState(false);
  useEffect(() => {
    setNative(Capacitor.isNativePlatform());
  }, []);

  // Inside OG BOT Messenger's Android app: O.G CA$H items only, no money sales (store-view.ts).
  if (isStoreView()) return <AppStoreView />;
  // signals.ogbot.co.uk: the OG Signals store (the OG SIGNAL BOT), not the songs and coins store.
  if (app?.id === "og-signals") return <SignalsStore />;
  return <CoinStore editMode={search.edit} nativePaywall={native ? <Paywall /> : undefined} />;
}
