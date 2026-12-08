import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { getCashPay, payCashApp } from "@/lib/og-cash-apps.functions";

/**
 * Pay another OGSTREAMZ app with O.G CA$H (og-cash.server.ts payApp). The app sends the member here with the
 * price and a device challenge; after they tap Pay they go back with a one-time receipt the app's server claims.
 */
export const Route = createFileRoute("/cash-pay")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => ({
    app: typeof s.app === "string" ? s.app : "",
    amount: Number(s.amount) || 0,
    item: typeof s.item === "string" ? s.item : "",
    label: typeof s.label === "string" ? s.label : "",
    c: typeof s.c === "string" ? s.c : "",
  }),
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session || data.session.user.is_anonymous) {
      const next = location.pathname + location.searchStr;
      throw redirect({ to: "/welcome", search: { next } as never });
    }
  },
  head: () => ({
    meta: [{ title: "Pay with O.G CA$H | OG B0T" }, { name: "robots", content: "noindex" }],
  }),
  component: CashPay,
});

const REASONS: Record<string, string> = {
  not_enough: "You haven't got enough O.G CA$H for this.",
  app_daily_cap: "This app has reached its daily O.G CA$H limit. Try again tomorrow.",
  unknown_app: "This app can't take O.G CA$H yet.",
  bad_request: "Something's wrong with this payment link. Go back and try again.",
};

function CashPay() {
  const search = Route.useSearch();
  const info = useServerFn(getCashPay);
  const pay = useServerFn(payCashApp);
  const [state, setState] = useState<{
    ok: boolean;
    appName: string | null;
    balance: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    info({ data: search })
      .then(setState)
      .catch(() => setError("Couldn't load this. Check your connection and try again."));
  }, [info, search]);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await pay({ data: search });
      if (r.ok) {
        window.location.assign(r.url);
        return;
      }
      setError(REASONS[r.reason] ?? "That didn't go through. Nothing was taken.");
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    }
    setBusy(false);
  };

  const short = state ? state.balance < search.amount : false;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <div className="space-y-4 rounded-2xl border border-primary/30 bg-card p-6 shadow-card">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Pay with O.G CA$H
        </p>
        {!state && !error && (
          <p className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Getting ready…
          </p>
        )}
        {state && !state.ok && <p className="text-muted-foreground">{REASONS.bad_request}</p>}
        {state?.ok && (
          <>
            <h1 className="font-display text-2xl font-bold">{search.label}</h1>
            <p className="text-muted-foreground">
              for <span className="font-semibold text-foreground">{state.appName}</span>
            </p>
            <div className="flex items-baseline justify-between rounded-xl border border-border bg-background/40 p-4">
              <span className="text-muted-foreground">Price</span>
              <span className="font-display text-2xl font-bold text-coin">
                {search.amount} O.G CA$H
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              You have <span className="font-semibold text-foreground">{state.balance}</span> O.G
              CA$H. O.G CA$H has no cash value and can't be paid out.
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-400">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2">
          {state?.ok && (
            <Button className="w-full font-bold" disabled={busy || short} onClick={() => void go()}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {short ? "Not enough O.G CA$H" : `Pay ${search.amount} O.G CA$H`}
            </Button>
          )}
          {short && (
            <Button asChild variant="outline" className="w-full">
              <Link to="/store">Get O.G CA$H</Link>
            </Button>
          )}
          <Button variant="outline" className="w-full" onClick={() => window.history.back()}>
            Cancel
          </Button>
        </div>
      </div>
    </main>
  );
}
