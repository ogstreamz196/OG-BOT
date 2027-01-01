// "Hear one" on Di55 TRACKZ's front page: a few seconds of a finished, clean track. Nothing downloads until it's tapped.
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { claimAudio } from "@/lib/audio-focus";
import sample from "@/assets/characters/sample-five-minutes-away.mp3?url";
import { cn } from "@/lib/utils";

export function SampleTrack({ className }: { className?: string }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);

  function toggle() {
    if (!audio.current) {
      const a = new Audio(sample);
      a.onplay = () => setOn(true);
      a.onpause = () => setOn(false);
      a.onended = () => setOn(false);
      audio.current = a;
    }
    if (on) audio.current.pause();
    else {
      claimAudio(audio.current);
      void audio.current.play().catch(() => setOn(false));
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? "Stop the sample track" : "Play a sample: 5 Minutes Away"}
      className={cn(
        "inline-flex min-h-12 items-center justify-center gap-3 rounded-2xl border border-white/20 bg-background/70 px-5 text-sm font-black uppercase tracking-wide backdrop-blur-md transition hover:border-white/45",
        className,
      )}
    >
      {on ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
      {on ? "Stop" : "Hear one"}
      <span aria-hidden className="flex h-4 items-end gap-[3px]">
        {[0.5, 0.9, 0.65, 1].map((h, i) => (
          <span
            key={i}
            className={cn("w-[3px] origin-bottom rounded-full bg-primary", on && "og-eq")}
            style={{ height: `${h * 100}%`, animationDelay: `${i * 0.13}s` }}
          />
        ))}
      </span>
    </button>
  );
}
