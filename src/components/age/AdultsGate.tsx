import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { askAge, useAge } from "@/hooks/use-age";
import { supabase } from "@/integrations/supabase/client";

/**
 * An adults-only app (registry.ts, adultsOnly): nothing inside opens until the account's own age group says adult.
 * Neutral on purpose: it never says which age opens it. The server checks again on every call.
 */
export function AdultsGate({ on, children }: { on: boolean; children: ReactNode }) {
  const { band, ready } = useAge();
  if (!on || band === "adult") return children;
  if (!ready) return null;
  return (
    <div className="mx-auto mt-16 max-w-sm space-y-4 px-4 text-center">
      <h1 className="font-display text-2xl font-black">
        {band ? "This app isn't available on your account" : "One question first"}
      </h1>
      {band ? null : (
        <>
          <p className="text-muted-foreground">We need your date of birth to carry on.</p>
          <Button className="min-h-11 w-full" onClick={askAge}>
            Continue
          </Button>
        </>
      )}
      <Button asChild variant="outline" className="min-h-11 w-full">
        <a href="/delete-account">Delete this account</a>
      </Button>
      <Button
        variant="ghost"
        className="min-h-11 w-full"
        onClick={() => void supabase.auth.signOut().then(() => window.location.assign("/welcome"))}
      >
        Sign out
      </Button>
    </div>
  );
}
