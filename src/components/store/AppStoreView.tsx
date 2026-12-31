import { StoreItemsSection } from "@/components/store/StoreItemsSection";
import { useProfile } from "@/hooks/use-profile";

/** The OG Store inside OG BOT Messenger's Android app: the balance and what O.G CA$H buys. No money sales (store-view.ts). */
export function AppStoreView() {
  const { data: profile } = useProfile();
  const balance = profile?.coin_balance ?? 0;
  return (
    <div className="og-store store-clean mx-auto w-full max-w-6xl space-y-8 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <header className="og-store__hero flex items-center justify-between gap-4 p-4">
        <h1 className="og-store__title text-2xl leading-none">OG Store</h1>
        <div
          role="status"
          aria-label={`Balance ${balance} O.G CA$H`}
          className="og-store__balance px-3 py-2"
        >
          <p className="og-store__eyebrow text-[0.62rem]">O.G CA$H</p>
          <p className="font-mono text-xl font-bold tabular-nums leading-tight">{balance}</p>
        </div>
      </header>
      <StoreItemsSection />
    </div>
  );
}
