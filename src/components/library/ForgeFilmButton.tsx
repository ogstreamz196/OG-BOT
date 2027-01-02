import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Clapperboard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/use-auth";
import { useRole } from "@/hooks/use-role";
import { useIsNativeApp } from "@/hooks/use-signals-portal";
import { canSend, filmWords, NO_FILM, underWay } from "@/lib/forge-film";
import { myForgeFilms, sendForgeFilm } from "@/lib/forge-film.functions";
import { cn } from "@/lib/utils";

export const FILMS_KEY = "forge-films";

/** Music videos are open for dev and the Boss only, on the website (the Boss, 2027-01-02: "unlock it for dev"). */
export function useCanFilm(): boolean {
  const { isDev } = useRole();
  return isDev && useIsNativeApp() === false;
}

/**
 * The video button on the Boss's own library tracks: one yes sends it to his Forge, and OG Messenger puts the film on the
 * OG B0T YouTube channel by itself. Everyone else sees nothing.
 */
export function ForgeFilmButton({
  songId,
  ownerId,
  title,
  ready,
}: {
  songId: string;
  ownerId?: string | null;
  title: string;
  ready: boolean;
}) {
  const open = useCanFilm();
  const { user } = useAuth();
  const mine = open && !!user && ownerId === user.id;
  const qc = useQueryClient();
  const load = useServerFn(myForgeFilms);
  const send = useServerFn(sendForgeFilm);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data, isError } = useQuery({
    queryKey: [FILMS_KEY, user?.id],
    queryFn: () => load(),
    enabled: mine,
    staleTime: 20_000,
    refetchInterval: (q) => (Object.values(q.state.data ?? {}).some(underWay) ? 30_000 : false),
  });
  if (!mine) return null;
  const film = data?.[songId] ?? NO_FILM;
  const working = busy || underWay(film);

  async function go() {
    setBusy(true);
    try {
      const v = await send({ data: { songId } });
      toast.success(filmWords(v));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "It couldn't be sent. Try again.");
    } finally {
      await qc.invalidateQueries({ queryKey: [FILMS_KEY] });
      setBusy(false);
    }
  }

  function press() {
    if (isError) return void toast.error("The video list couldn't be loaded. Refresh the page.");
    if (canSend(film)) return setAsking(true);
    toast(
      filmWords(film),
      film.youtube
        ? {
            action: {
              label: "Open",
              onClick: () =>
                window.open(`https://youtu.be/${film.youtube}`, "_blank", "noopener,noreferrer"),
            },
          }
        : undefined,
    );
  }

  const label = canSend(film) ? `Make a music video of ${title}` : `${title}: ${filmWords(film)}`;
  return (
    <>
      <button
        type="button"
        onClick={press}
        disabled={busy || !ready || (!data && !isError)}
        aria-label={label}
        title={canSend(film) ? "Make a music video" : filmWords(film)}
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-colors disabled:opacity-40",
          film.state === "booked"
            ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
            : film.state === "failed"
              ? "border-rose-400/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
              : "border-primary/40 bg-primary/15 text-primary hover:bg-primary/25",
        )}
      >
        {working ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : film.state === "booked" ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Clapperboard className="h-3.5 w-3.5" />
        )}
      </button>
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Make a music video?</AlertDialogTitle>
            <AlertDialogDescription>
              {film.state === "failed" && film.note ? `Last time: ${film.note} ` : ""}"{title}" goes
              to your Forge as a full-length video. When it's done, OG Messenger tells your phone
              and puts it on the OG B0T YouTube channel by itself.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Not now</AlertDialogCancel>
            <AlertDialogAction onClick={() => void go()}>Send video</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
