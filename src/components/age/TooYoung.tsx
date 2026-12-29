import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { MIN_AGE } from "@/lib/age-mode";

/** Under 13: the account waits until they're old enough (the terms' minimum age). */
export function TooYoung() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 text-center">
      <div className="max-w-sm space-y-3">
        <h1 className="font-display text-2xl font-black">Come back when you're older</h1>
        <p className="text-muted-foreground">
          OG B0T is for people aged {MIN_AGE} and over. A parent or guardian can ask us to delete
          this account.
        </p>
        <div className="grid gap-2">
          <Button asChild className="min-h-11">
            <a href="/delete-account">Delete this account</a>
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => void supabase.auth.signOut().then(() => window.location.assign("/"))}
          >
            Sign out
          </Button>
        </div>
      </div>
    </main>
  );
}
