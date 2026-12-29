import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useFirstSteps } from "@/hooks/use-first-steps";
import { useProfile } from "@/hooks/use-profile";
import { hasRealEmail } from "@/lib/setup-steps";
import { isValidUsername, usernameFrom } from "@/lib/call-name";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ogBotLogo } from "@/assets/ogbot-logo";

/**
 * "What shall we call you?": every new member, once, after the birthday question (the Boss, 2026-12-29).
 * Required (the Boss, 2026-11-28: every account needs a username): it can't be closed until a name is saved.
 */
export function UsernamePrompt() {
  const { user } = useAuth();
  const { askName } = useFirstSteps();
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  // The username they joined with, ready to keep. Never a name made from their email address.
  const joinedAs = profile?.display_name ?? "";
  const keep = isValidUsername(joinedAs) && !hasRealEmail(user?.email) ? joinedAs : "";
  useEffect(() => {
    if (askName) setName((cur) => cur || keep);
  }, [askName, keep]);

  if (!askName || !user) return null;
  const username = usernameFrom(name, user.id, user.email);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!username || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: username })
        .eq("id", user.id);
      if (error) throw error;
      const { error: noted } = await supabase.auth.updateUser({
        data: { display_name: username, name_asked: true },
      });
      if (noted) throw noted;
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success(`You're ${username} now.`);
    } catch (err) {
      const why = (err as Error).message ?? "";
      toast.error(
        why.includes("duplicate")
          ? "That name is taken."
          : "Couldn't save your name. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open>
      <DialogContent className="max-w-sm rounded-2xl bg-[#0b0f24] [&>button:last-child]:hidden">
        <DialogHeader className="items-center !text-center">
          <img
            src={ogBotLogo.large}
            alt=""
            className="mb-1 h-16 w-16 rounded-full object-cover ring-2 ring-primary/50 ring-offset-2 ring-offset-card"
          />
          <DialogTitle className="text-balance text-2xl font-black leading-tight">
            What shall we call you?
          </DialogTitle>
          <DialogDescription>
            It&apos;s the name OG B0T uses and everyone sees in the 0G F0RUM.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <Input
            autoComplete="nickname"
            aria-label="Your name"
            placeholder="e.g. Sam"
            value={name}
            maxLength={30}
            onChange={(e) => setName(e.target.value)}
            className="h-12 text-center text-base"
            required
          />
          <p aria-live="polite" className="min-h-5 text-center text-sm text-muted-foreground">
            {username && username !== name.trim() ? (
              <>
                You&apos;ll be <b className="text-foreground">{username}</b>
              </>
            ) : name.trim() && !username ? (
              "Use at least one letter."
            ) : null}
          </p>
          <Button type="submit" disabled={busy || !username} className="h-12 w-full">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "That's me"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
