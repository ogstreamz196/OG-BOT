import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Loader2, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VideoOffers } from "@/components/videos/VideoOffers";
import { askAge, useAge } from "@/hooks/use-age";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { VIDEO_BUCKET, VIDEO_COST } from "@/lib/insult-video";
import { MAX_VIDEO_MB } from "@/lib/music-videos";
import {
  addMusicVideo,
  listMusicVideos,
  removeMusicVideo,
  startMusicVideo,
} from "@/lib/music-videos.functions";

const KEY = ["music-videos"];

/** OG B0T's music videos: free for adults, on the website only (music-videos.ts). The server checks the age. */
export function MusicVideosPage() {
  const { band, ready } = useAge();
  const { user } = useAuth();
  const list = useServerFn(listMusicVideos);
  const remove = useServerFn(removeMusicVideo);
  const qc = useQueryClient();
  const [removing, setRemoving] = useState<string | null>(null);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [...KEY, user?.id, band],
    queryFn: () => list(),
    enabled: ready && !!user,
    staleTime: 10 * 60_000,
  });

  async function takeDown(id: string, title: string) {
    if (!window.confirm(`Remove "${title}" for everyone? This can't be undone.`)) return;
    setRemoving(id);
    try {
      await remove({ data: { id } });
      await qc.invalidateQueries({ queryKey: KEY });
      toast.success("Video removed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setRemoving(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-black">Music videos</h1>
        <p className="text-muted-foreground">OG B0T's own cartoons and tracks. Adults only.</p>
      </header>

      {isError ? (
        <div role="alert" className="space-y-3">
          <p>The videos couldn't be loaded.</p>
          <Button className="min-h-11" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : isPending ? (
        <p role="status" className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading videos
        </p>
      ) : !data.allowed ? (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card/60 p-8 text-center">
          <Lock className="h-8 w-8 text-coin" aria-hidden />
          <p>This page isn't available on your account.</p>
          {band === null && (
            <Button className="min-h-11" onClick={askAge}>
              Add my date of birth
            </Button>
          )}
        </div>
      ) : (
        <>
          {data.boss && <AddVideo />}
          {data.boss && <VideoOffers />}
          {data.videos.length === 0 && <p>No videos yet. The first ones are on the way.</p>}
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.videos.map((v) => (
              <li key={v.id} className="space-y-2">
                <video
                  src={v.url}
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={v.title}
                  className="aspect-[9/16] max-h-[70vh] w-full rounded-xl bg-black object-contain"
                />
                <div className="flex items-start justify-between gap-2">
                  <h2 className="min-w-0 break-words font-semibold">{v.title}</h2>
                  {data.boss && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0"
                      aria-label={`Remove ${v.title}`}
                      disabled={removing === v.id}
                      onClick={() => void takeDown(v.id, v.title)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <section className="space-y-3 rounded-2xl border border-border bg-card/60 p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Want one of your own?</h2>
            <p className="text-sm text-muted-foreground">
              PRO members can turn their own track into a one-minute cartoon for {VIDEO_COST} O.G
              CA$H. Open a finished track and choose Insult video. Like how it came out? Offer it
              for the community section of our YouTube channel.
            </p>
            <Button asChild className="min-h-11">
              <Link to="/library">Open my tracks</Link>
            </Button>
          </section>
        </>
      )}
    </main>
  );
}

function AddVideo() {
  const start = useServerFn(startMusicVideo);
  const add = useServerFn(addMusicVideo);
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!file) return;
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      toast.error(`Pick a video under ${MAX_VIDEO_MB} MB.`);
      return;
    }
    setBusy(true);
    try {
      const up = await start();
      const { error } = await supabase.storage
        .from(VIDEO_BUCKET)
        .uploadToSignedUrl(up.path, up.token, file, { contentType: "video/mp4" });
      if (error) throw new Error("The video didn't upload. It may be too big.");
      await add({ data: { id: up.id, title } });
      setTitle("");
      setFile(null);
      form.reset();
      await qc.invalidateQueries({ queryKey: KEY });
      toast.success("Video added");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="grid gap-4 rounded-2xl border border-coin/40 bg-card/60 p-4 sm:grid-cols-2 sm:p-6"
    >
      <h2 className="text-lg font-semibold sm:col-span-2">Add a video (only you see this)</h2>
      <div className="space-y-1.5">
        <Label htmlFor="mv-title">Title</Label>
        <Input
          id="mv-title"
          value={title}
          maxLength={80}
          required
          className="min-h-11"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="mv-file">MP4 file</Label>
        <Input
          id="mv-file"
          type="file"
          accept="video/mp4"
          required
          className="min-h-11"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      <Button type="submit" className="min-h-11 gap-2 sm:col-span-2" disabled={busy || !file}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {busy ? "Uploading" : "Add video"}
      </Button>
    </form>
  );
}
