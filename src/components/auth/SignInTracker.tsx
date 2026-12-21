import { readStored, writeStored } from "@/lib/safe-storage";
import { useEffect } from "react";
import { recordSignIn } from "@/lib/sign-in-tracking.functions";

/**
 * Mounted inside the authenticated layout. On first authenticated render
 * per browser-session, records only the account link and timestamp needed
 * for a non-sensitive boss notification.
 */
export function SignInTracker({ userId }: { userId: string }) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = `og:signin:recorded:${userId}`;
    if (readStored(key, "session")) return;
    writeStored(key, "1", "session");

    void recordSignIn({ data: {} }).catch(() => {});
  }, [userId]);

  return null;
}
