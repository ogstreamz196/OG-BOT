import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { answerVideoOffer, listVideoOffers } from "@/lib/insult-video.functions";

const KEY = ["video-offers"];

/** Boss only: members' videos offered for our channel. Watch each one, post it on YouTube by hand, then say so. */
export function VideoOffers() {
  const list = useServerFn(listVideoOffers);
  const answer = useServerFn(answerVideoOffer);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data, isError } = useQuery({ queryKey: KEY, queryFn: () => list() });

  async function say(id: string, share: "posted" | "no") {
    setBusy(true);
    try {
      await answer({ data: { id, share } });
      toast.success(share === "posted" ? "Marked as posted" : "Turned down");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await qc.invalidateQueries({ queryKey: KEY });
      setBusy(false);
    }
  }

  if (isError) return <p role="alert">Members' offers couldn't be loaded. Refresh to try again.</p>;
  if (!data?.length) return null;
  return (
    <section className="space-y-4 rounded-2xl border border-coin/40 bg-card/60 p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">
          Offered for YouTube ({data.length}, only you see this)
        </h2>
        <p className="text-sm text-muted-foreground">
          Turn down real names, hate and heavy swearing: they can get the channel a strike.
        </p>
      </div>
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((o) => (
          <li key={o.id} className="space-y-2">
            <video
              src={o.url}
              controls
              playsInline
              preload="metadata"
              aria-label={o.title}
              className="max-h-[60vh] w-full rounded-xl bg-black object-contain"
            />
            <h3 className="break-words font-semibold">{o.title}</h3>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" className="min-h-11 gap-2">
                <a href={`${o.url}&download=${encodeURIComponent(`${o.title}.mp4`)}`}>
                  <Download className="h-4 w-4" /> Download
                </a>
              </Button>
              <Button className="min-h-11" disabled={busy} onClick={() => void say(o.id, "posted")}>
                I posted it
              </Button>
              <Button
                variant="ghost"
                className="min-h-11"
                disabled={busy}
                onClick={() => void say(o.id, "no")}
              >
                Turn down
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
