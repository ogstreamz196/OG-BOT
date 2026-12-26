import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { syncStorePurchases } from "@/lib/store-purchases.functions";
import type { CustomerInfo, Offerings, Package } from "@revenuecat/purchases-js";
import {
  configureRevenueCat,
  getCustomerInfo,
  getOfferings,
  purchasePackage as rcPurchasePackage,
  checkVipEntitlement,
} from "@/lib/revenuecat";

/** "credited": paid and on the account. "pending": paid, the account catches up shortly. false: not bought. */
export type PurchaseResult = "credited" | "pending" | false;

interface RevenueCatContextType {
  isConfigured: boolean;
  isVip: boolean;
  customerInfo: CustomerInfo | null;
  offerings: Offerings | null;
  loading: boolean;
  purchasePackage: (pkg: Package) => Promise<PurchaseResult>;
  refreshInfo: () => Promise<void>;
  /** Put anything bought in the app on the account; true when it worked. */
  creditPurchases: () => Promise<boolean>;
  /** Load and configure the SDK (done on first use, see useRevenueCat). */
  activate: () => void;
}

const RevenueCatContext = createContext<RevenueCatContextType | undefined>(undefined);

export function RevenueCatProvider({
  children,
  userId, // Pass the authenticated user ID here when available
}: {
  children: React.ReactNode;
  userId?: string;
}) {
  const [isConfigured, setIsConfigured] = useState(false);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [offerings, setOfferings] = useState<Offerings | null>(null);
  const [isVip, setIsVip] = useState(false);
  const [loading, setLoading] = useState(true);
  // Nothing is downloaded until a purchase screen asks for it.
  const [wanted, setWanted] = useState(false);
  const activate = useCallback(() => setWanted(true), []);
  const queryClient = useQueryClient();
  const sync = useServerFn(syncStorePurchases);

  const creditPurchases = useCallback(async (): Promise<boolean> => {
    if (!userId || !Capacitor.isNativePlatform()) return false;
    try {
      const { coinsAdded, pro } = await sync();
      if (coinsAdded || pro) void queryClient.invalidateQueries();
      return true;
    } catch (error) {
      console.error("Couldn't credit app purchases yet", error);
      return false;
    }
  }, [userId, sync, queryClient]);

  // Every time the app opens: PRO renewals, and any purchase that couldn't be credited at the time.
  useEffect(() => {
    void creditPurchases();
  }, [creditPurchases]);

  useEffect(() => {
    // Configure RC on first use, and again if the signed-in user changes.
    if (!wanted) return;
    let cancelled = false;
    (async () => {
      await configureRevenueCat(userId);
      if (cancelled) return;
      setIsConfigured(true);
      await refreshInfo();
    })();
    return () => {
      cancelled = true;
    };
  }, [wanted, userId]);

  const refreshInfo = async () => {
    setLoading(true);
    try {
      const [info, offers, vipStatus] = await Promise.all([
        getCustomerInfo(),
        getOfferings(),
        checkVipEntitlement(),
      ]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped table/SDK shape
      setCustomerInfo(info as any);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped table/SDK shape
      setOfferings(offers as any);
      setIsVip(vipStatus);
    } catch (error) {
      console.error("Error fetching RevenueCat data", error);
    } finally {
      setLoading(false);
    }
  };

  const purchasePackage = async (pkg: Package): Promise<PurchaseResult> => {
    try {
      const updatedInfo = await rcPurchasePackage(pkg);
      if (updatedInfo) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped table/SDK shape
        setCustomerInfo(updatedInfo as any);
        const vipStatus = updatedInfo.entitlements.active["og_vip_pass"] !== undefined;
        setIsVip(vipStatus);
        return (await creditPurchases()) || (await creditPurchases()) ? "credited" : "pending";
      }
      return false;
    } catch (error) {
      console.error("Purchase error", error);
      return false; // Error handled inside purchasePackage, could be cancellation
    }
  };

  const value = useMemo(
    () => ({
      isConfigured,
      isVip,
      customerInfo,
      offerings,
      loading,
      purchasePackage,
      refreshInfo,
      creditPurchases,
      activate,
    }),
    [isConfigured, isVip, customerInfo, offerings, loading, activate, creditPurchases],
  );
  return <RevenueCatContext.Provider value={value}>{children}</RevenueCatContext.Provider>;
}

// Safe default while the provider is still loading (server render / before hydration).
const LOADING_CONTEXT: RevenueCatContextType = {
  isConfigured: false,
  isVip: false,
  customerInfo: null,
  offerings: null,
  loading: true,
  purchasePackage: async () => false,
  refreshInfo: async () => {},
  creditPurchases: async () => false,
  activate: () => {},
};

/**
 * RevenueCat for in-app purchases in the phone apps. On the website coins
 * and VIP are sold through Stripe, so the SDK (~950KB) is never loaded
 * there. `enabled` lets a closed sheet wait until it opens.
 */
export function useRevenueCat(enabled = true) {
  const ctx = useContext(RevenueCatContext);
  const activate = ctx?.activate;
  useEffect(() => {
    if (enabled && activate && Capacitor.isNativePlatform()) activate();
  }, [enabled, activate]);
  return ctx ?? LOADING_CONTEXT;
}
