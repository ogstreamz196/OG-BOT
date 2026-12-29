import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { answerVideoOffer, loadVideoDesk, videoIsDown } from "@/lib/insult-video.functions";
import type { VideoOffer } from "@/lib/insult-video.server";

const KEY = ["video-desk"];
const when = (at: number) =>
  new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** Boss only: members' videos to check, each with what the member agreed to, and the ones to take off YouTube. */
export function VideoOffers() {
  const list = useServerFn(loadVideoDesk);
  const answer = useServerFn(answerVideoOffer);
  const down = useServerFn(videoIsDown);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data, isError } = useQuery({ queryKey: KEY, queryFn: () => list() });

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await qc.invalidateQueries({ queryKey: KEY });
      setBusy(false);
    }
  }

  if (isError) return <p role="alert">Members' videos couldn't be loaded. Refresh to try again.</p>;
  if (!data?.offers.length && !data?.takedowns.length) return null;
  return (
    <>
      {data.takedowns.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-destructive/60 bg-card/60 p-4 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">Take off YouTube ({data.takedowns.length})</h2>
            <p className="text-sm text-muted-foreground">
              These members no longer agree. Delete the video on YouTube, then say so here.
            </p>
          </div>
          <ul className="space-y-4">
            {data.takedowns.map((t) => (
              <li key={t.id} className="space-y-2">
                <h3 className="break-words font-semibold">{t.title}</h3>
                <p className="text-sm">
                  {t.why === "deleted" ? "Account deleted" : "Yes taken back"}, {when(t.at)}.{" "}
                  {t.link ? (
                    <a
                      href={t.link}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all font-semibold underline"
                    >
                      {t.link}
                    </a>
                  ) : (
                    "No link was saved: check the channel in case it was already uploaded."
                  )}
                </p>
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={busy}
                  onClick={() => void act(() => down({ data: { id: t.id } }), "Taken off the list")}
                >
                  It's not on YouTube now
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.offers.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-coin/40 bg-card/60 p-4 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold">
              Members' videos to check ({data.offers.length}, only you see this)
            </h2>
            <p className="text-sm text-muted-foreground">
              Turn down real names, hate and heavy swearing: they can get the channel a strike.
            </p>
          </div>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.offers.map((o) => (
              <Offer
                key={o.id}
                offer={o}
                busy={busy}
                say={(a, done) => void act(() => answer({ data: { id: o.id, answer: a } }), done)}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Offer({
  offer: o,
  busy,
  say,
}: {
  offer: VideoOffer;
  busy: boolean;
  say: (answer: "approved" | "no" | { link: string }, done: string) => void;
}) {
  const [link, setLink] = useState("");
  return (
    <li className="min-w-0 space-y-2">
      <video
        src={o.url}
        controls
        playsInline
        preload="metadata"
        aria-label={o.title}
        className="max-h-[60vh] w-full rounded-xl bg-black object-contain"
      />
      <h3 className="break-words font-semibold">{o.title}</h3>
      <details className="text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">
          What the member agreed to
        </summary>
        {o.consent ? (
          <div className="space-y-2 text-muted-foreground">
            <p>
              Ordered {when(o.consent.at)}, wording {o.consent.version}
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {o.consent.said.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
            <ul className="space-y-1">
              {o.consent.log.map((l) => (
                <li key={l.at}>
                  YouTube {l.youtube ? "yes" : "no"}, {when(l.at)}, wording {l.version}: {l.words}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-muted-foreground">
            Ordered before 29 Dec 2026: they ticked the old "put it on YouTube" box. No full record.
          </p>
        )}
      </details>
      <div className="flex flex-wrap gap-2">
        {!o.approved && (
          <Button className="min-h-11" disabled={busy} onClick={() => say("approved", "Approved")}>
            Approve
          </Button>
        )}
        <Button asChild variant="outline" className="min-h-11 gap-2">
          <a href={`${o.url}&download=${encodeURIComponent(`${o.title}.mp4`)}`}>
            <Download className="h-4 w-4" aria-hidden /> Download
          </a>
        </Button>
        <Button
          variant="ghost"
          className="min-h-11"
          disabled={busy}
          onClick={() => say("no", "Turned down")}
        >
          Turn down
        </Button>
      </div>
      {o.approved && (
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            say({ link }, "Saved. The member can see the link");
          }}
        >
          <Label htmlFor={`yt-${o.id}`}>Approved. Put it on YouTube, then paste its link</Label>
          <div className="flex gap-2">
            <Input
              id={`yt-${o.id}`}
              value={link}
              required
              maxLength={300}
              inputMode="url"
              placeholder="https://youtu.be/..."
              className="min-h-11 min-w-0"
              onChange={(e) => setLink(e.target.value)}
            />
            <Button type="submit" className="min-h-11" disabled={busy || !link.trim()}>
              Save
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
