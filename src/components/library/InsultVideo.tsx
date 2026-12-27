import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { useAge } from "@/hooks/use-age";
import { useRole } from "@/hooks/use-role";
import { VIDEO_COST, VIDEO_LOOKS, VIDEO_WAIT_DAYS, type VideoLook } from "@/lib/insult-video";
import {
  cancelInsultVideo,
  myInsultVideo,
  offerInsultVideo,
  orderInsultVideo,
} from "@/lib/insult-video.functions";

/** A one-minute cartoon video of the member's own track (insult-video.ts). 18+ on the website, PRO only. */
export function InsultVideo({
  songId,
  title,
  ready,
}: {
  songId: string;
  title: string;
  /** Finished and unlocked. */
  ready: boolean;
}) {
  const { savage } = useAge();
  const { hasVipRole, isBoss, isDev } = useRole();
  const qc = useQueryClient();
  const load = useServerFn(myInsultVideo);
  const order = useServerFn(orderInsultVideo);
  const cancel = useServerFn(cancelInsultVideo);
  const offer = useServerFn(offerInsultVideo);
  const [look, setLook] = useState<VideoLook>("cartoon");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pro = hasVipRole || isBoss || isDev;
  const key = ["insult-video", songId];
  const { data: v, isError } = useQuery({
    queryKey: key,
    queryFn: () => load({ data: { songId } }),
    enabled: savage && ready && pro,
    staleTime: 10_000,
    refetchInterval: (q) =>
      ["queued", "making"].includes(q.state.data?.state ?? "") ? 20_000 : false,
  });
  if (!savage || !ready) return null;

  async function act(fn: () => Promise<unknown>, said: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(said);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      setBusy(false);
    }
  }

  const open = v && ["none", "failed", "cancelled"].includes(v.state);
  return (
    <section
      aria-labelledby="insult-video"
      className="space-y-4 rounded-2xl border border-border bg-card/60 p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <Clapperboard className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 id="insult-video" className="text-lg font-semibold">
            Insult video <span className="text-xs font-bold text-primary">PRO · 18+</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            OG B0T turns the first minute of this track into a cartoon music video with made-up
            characters. Only you can see it, unless you offer it for our YouTube channel.
          </p>
        </div>
      </div>

      {!pro && <p className="text-sm">Insult videos come with PRO.</p>}
      {pro && isError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn't check your video. Refresh the page to try again.
        </p>
      )}

      {open && (
        <div className="space-y-4">
          {v.state === "failed" && (
            <p role="status" className="text-sm">
              {v.note} Your O.G CA$H is back in your balance.
            </p>
          )}
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-sm font-medium">Look</legend>
            {VIDEO_LOOKS.map((l) => (
              <Button
                key={l.id}
                type="button"
                variant={look === l.id ? "default" : "outline"}
                aria-pressed={look === l.id}
                className="min-h-11"
                onClick={() => setLook(l.id)}
              >
                {l.label}
              </Button>
            ))}
          </fieldset>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
            <Checkbox
              checked={agreed}
              onCheckedChange={(c) => setAgreed(c === true)}
              className="mt-0.5"
            />
            <span>
              It's banter between adults: anyone this track is about is over 18 and in on the joke.
              I won't use it to bully anyone.
            </span>
          </label>
          <Button
            disabled={!agreed || busy}
            className="min-h-11 gap-2"
            onClick={() =>
              void act(
                () => order({ data: { songId, look, agreed: true } }),
                "Your video is in the queue",
              )
            }
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Make the video for {VIDEO_COST} O.G CA$H
          </Button>
          <p className="text-xs text-muted-foreground">
            Videos are made one at a time while OG B0T's engine is on, so it can take a day or more.
            Not made within {VIDEO_WAIT_DAYS} days? Your O.G CA$H goes back.
          </p>
        </div>
      )}

      {v?.state === "queued" && (
        <div className="space-y-3">
          <p role="status" className="text-sm">
            In the queue. It starts when OG B0T's engine is free.
          </p>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={busy}
            onClick={() =>
              void act(() => cancel({ data: { songId } }), "Cancelled. Your O.G CA$H is back")
            }
          >
            Cancel and get my O.G CA$H back
          </Button>
        </div>
      )}
      {v?.state === "making" && (
        <div className="space-y-2">
          <Progress value={Math.max(3, v.pct)} aria-label="Video progress" />
          <p role="status" className="text-sm">
            Being made now, {v.pct}% done. You can leave this page.
          </p>
        </div>
      )}
      {v?.state === "done" && v.url && (
        <div className="space-y-3">
          <video
            src={v.url}
            controls
            playsInline
            preload="metadata"
            aria-label={`Insult video for ${title}`}
            className="mx-auto max-h-[70vh] w-full rounded-xl bg-black"
          />
          <Button asChild variant="outline" className="min-h-11 gap-2">
            <a href={`${v.url}&download=${encodeURIComponent(`${title || "insult-video"}.mp4`)}`}>
              <Download className="h-4 w-4" /> Download
            </a>
          </Button>
          {v.share === "posted" ? (
            <p role="status" className="text-sm">
              It's in the community section of our YouTube channel. Want it taken down? Message us.
            </p>
          ) : v.share === "no" ? (
            <p role="status" className="text-sm">
              This one can't go on our YouTube channel. It's still yours to keep here.
            </p>
          ) : (
            <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
              <Checkbox
                checked={v.share === "asked"}
                disabled={busy}
                onCheckedChange={(c) =>
                  void act(
                    () => offer({ data: { songId, on: c === true } }),
                    c === true ? "Sent. We'll watch it first" : "Taken back",
                  )
                }
                className="mt-0.5"
              />
              <span>
                Put it in the community section of OGSTREAMZ's YouTube channel. Anyone could watch
                it, so nobody's real name can be in it. We watch every video first and don't post
                them all. Your name and email aren't shown.
              </span>
            </label>
          )}
        </div>
      )}
    </section>
  );
}
