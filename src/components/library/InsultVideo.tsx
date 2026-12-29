import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Clapperboard, Download, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { useAge } from "@/hooks/use-age";
import { useProfile } from "@/hooks/use-profile";
import {
  CONSENT,
  CONSENT_VERSION,
  MUST_AGREE,
  VIDEO_COST,
  VIDEO_WAIT_DAYS,
  waitWords,
} from "@/lib/insult-video";
import {
  cancelInsultVideo,
  myInsultVideo,
  orderInsultVideo,
  setVideoYoutube,
} from "@/lib/insult-video.functions";

/** Where "Turn it into a music video" links land on the track's page. */
export const VIDEO_HASH = "music-video";

const NO_TICKS = { video: false, adult: false, words: false, people: false, youtube: false };

function Tick({
  on,
  set,
  disabled,
  children,
}: {
  on: boolean;
  set: (on: boolean) => void;
  disabled?: boolean;
  children: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
      <Checkbox
        checked={on}
        disabled={disabled}
        onCheckedChange={(c) => set(c === true)}
        data-no-tap-min
        data-compact
        className="mt-0.5 h-5 w-5"
      />
      <span>{children}</span>
    </label>
  );
}

/** A one-minute music video of the member's own track, starring OG B0T (insult-video.ts). 18+, website only. */
export function InsultVideo({
  songId,
  title,
  unlocked,
}: {
  songId: string;
  title: string;
  unlocked: boolean;
}) {
  const { savage } = useAge();
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const load = useServerFn(myInsultVideo);
  const order = useServerFn(orderInsultVideo);
  const cancel = useServerFn(cancelInsultVideo);
  const youtube = useServerFn(setVideoYoutube);
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState(NO_TICKS);
  const [busy, setBusy] = useState(false);
  const key = ["insult-video", songId];
  const { data: v, isError } = useQuery({
    queryKey: key,
    queryFn: () => load({ data: { songId } }),
    enabled: savage && unlocked,
    staleTime: 10_000,
    refetchInterval: (q) =>
      ["queued", "making"].includes(q.state.data?.state ?? "") ? 20_000 : false,
  });
  // The section appears after the track has loaded, too late for the browser's own jump to it.
  const jump = useCallback((el: HTMLElement | null) => {
    if (el && window.location.hash === `#${VIDEO_HASH}`) el.scrollIntoView({ block: "start" });
  }, []);
  if (!savage) return null;

  async function act(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await fn();
      setAsking(false);
      setSaid(NO_TICKS);
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await qc.invalidateQueries({ queryKey: key });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      setBusy(false);
    }
  }
  const sayYoutube = (on: boolean) =>
    void act(
      () => youtube({ data: { songId, on, version: CONSENT_VERSION } }),
      on ? "Saved. A person checks it before it goes up" : "Taken back",
    );

  // Never while locked, even if an older answer is still in the cache.
  const open = unlocked && v && ["none", "failed", "cancelled"].includes(v.state);
  const balance = profile?.coin_balance;
  const short = balance != null && balance < VIDEO_COST;
  return (
    <section
      ref={jump}
      id={VIDEO_HASH}
      aria-labelledby="music-video-title"
      className="scroll-mt-20 space-y-4 rounded-2xl border border-border bg-card/60 p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <Clapperboard className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 id="music-video-title" className="text-lg font-semibold">
            Music video <span className="text-xs font-bold text-primary">18+</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            OG B0T stars in a one-minute video of this track, made from its first minute. Only you
            can see it here.
          </p>
        </div>
      </div>

      {!unlocked && <p className="text-sm">Unlock the full track first, then you can order it.</p>}
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn't check your video. Refresh the page to try again.
        </p>
      )}

      {open && v.state === "failed" && (
        <p role="status" className="text-sm">
          {v.note} Your O.G CA$H is back in your balance.
        </p>
      )}
      {open && !asking && (
        <Button
          className="h-auto min-h-11 w-full whitespace-normal py-2 sm:w-auto"
          onClick={() => setAsking(true)}
        >
          Turn it into a music video, {VIDEO_COST} O.G CA$H
        </Button>
      )}
      {open && asking && (
        <div className="space-y-4">
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-semibold">
              You need to agree to all of these
            </legend>
            {MUST_AGREE.map((k) => (
              <Tick key={k} on={said[k]} set={(on) => setSaid((s) => ({ ...s, [k]: on }))}>
                {CONSENT[k]}
              </Tick>
            ))}
          </fieldset>
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="sr-only">YouTube, your choice</legend>
            <p className="text-sm font-semibold">Your choice. You get your video either way</p>
            <Tick on={said.youtube} set={(on) => setSaid((s) => ({ ...s, youtube: on }))}>
              {CONSENT.youtube}
            </Tick>
          </fieldset>
          {short && (
            <p role="status" className="text-sm">
              You have {balance} O.G CA$H and a video costs {VIDEO_COST}.{" "}
              <Link to="/store" className="font-semibold text-coin underline">
                Get more
              </Link>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={busy || short || !MUST_AGREE.every((k) => said[k])}
              className="min-h-11 gap-2"
              onClick={() =>
                void act(
                  () => order({ data: { songId, said: { ...said, version: CONSENT_VERSION } } }),
                  "Your video is in the queue",
                )
              }
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Pay {VIDEO_COST} O.G CA$H and make it
            </Button>
            <Button
              variant="ghost"
              className="min-h-11"
              disabled={busy}
              onClick={() => {
                setAsking(false);
                setSaid(NO_TICKS);
              }}
            >
              Not now
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Ready in {waitWords(v.ahead ?? 0)} if OG B0T's engine is on. It makes one video at a
            time, and longer waits happen when it's off. Not made within {VIDEO_WAIT_DAYS} days?
            Your O.G CA$H goes back.
          </p>
        </div>
      )}

      {v?.state === "queued" && (
        <div className="space-y-3">
          <p role="status" className="text-sm">
            {v.ahead ? `In the queue, ${v.ahead} in front of you.` : "In the queue, you're next."}{" "}
            Ready in {waitWords(v.ahead ?? 0)} if OG B0T's engine is on. You can leave this page.
          </p>
          <Button
            variant="outline"
            className="h-auto min-h-11 whitespace-normal py-2"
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
      {v?.state === "done" && !v.url && (
        <p role="alert" className="text-sm">
          Your video is ready but couldn't be opened. Refresh the page to try again.
        </p>
      )}
      {v?.state === "done" && v.url && (
        <div className="space-y-3">
          <video
            src={v.url}
            controls
            playsInline
            preload="metadata"
            aria-label={`Music video for ${title || "your track"}`}
            className="mx-auto max-h-[70vh] w-full rounded-xl bg-black"
          />
          <Button asChild variant="outline" className="min-h-11 gap-2">
            <a href={`${v.url}&download=${encodeURIComponent(`${title || "music-video"}.mp4`)}`}>
              <Download className="h-4 w-4" aria-hidden /> Download
            </a>
          </Button>
        </div>
      )}

      {v && !["none", "failed", "cancelled"].includes(v.state) && (
        <div className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">YouTube</h3>
          {v.share === "no" ? (
            <p role="status" className="text-sm">
              This one can't go on our channel. It's still yours to keep here.
            </p>
          ) : v.share === "withdrawn" ? (
            <p role="status" className="text-sm">
              You took this one back. If it's on our channel, we'll take it down.
            </p>
          ) : v.youtube ? (
            <>
              <p role="status" className="text-sm">
                {v.share === "posted"
                  ? "It's on our channel."
                  : v.share === "approved"
                    ? "Checked and approved. It's going up soon."
                    : v.state === "done"
                      ? "Waiting for a person to check it."
                      : "You said yes. A person checks it once it's made."}
              </p>
              <div className="flex flex-wrap gap-2">
                {v.link && (
                  <Button asChild variant="outline" className="min-h-11 gap-2">
                    <a href={v.link} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" aria-hidden /> Watch on YouTube
                    </a>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="min-h-11"
                  disabled={busy}
                  onClick={() => sayYoutube(false)}
                >
                  Take my yes back
                </Button>
              </div>
            </>
          ) : (
            <Tick on={false} disabled={busy} set={(on) => on && sayYoutube(true)}>
              {CONSENT.youtube}
            </Tick>
          )}
        </div>
      )}
    </section>
  );
}
