// Remote screen (the Boss, 2026-12-06: "remote connect via the bot to view and control desktop ... all
// automatically ... minimal clicks"). The member opens this in the OG Signals app and sees their own PC's
// desktop, a frame at a time, and taps to click, scrolls and types. It's their own machine and account; the
// bot only captures the screen and moves the pointer/keyboard when this page is open and asks. Website-only
// (the page is hidden in the store apps). Frames come through the same private links as remote files.
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CornerDownLeft, Loader2, Monitor, MousePointerClick, Play, Square } from "lucide-react";
import { SettingsCard } from "@/components/settings/SettingsCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  fetchFrame,
  getScreenStatus,
  requestFrame,
  sendInput,
} from "@/lib/remote-screen.functions";
import type { InputEvent, ScreenKey } from "@/lib/remote-screen";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function RemoteScreenPanel() {
  const status = useServerFn(getScreenStatus);
  const ask = useServerFn(requestFrame);
  const fetchF = useServerFn(fetchFrame);
  const input = useServerFn(sendInput);

  const q = useQuery({ queryKey: ["screen-status"], queryFn: () => status(), staleTime: 30_000 });
  const [live, setLive] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [rightClick, setRightClick] = useState(false);
  const [typed, setTyped] = useState("");
  const running = useRef(false);
  const token = useRef<string | undefined>(undefined);
  const lastUrl = useRef<string | null>(null);

  const hasKey = q.data?.hasKey ?? false;
  const ready = q.data?.ready ?? false;

  const send = useCallback(
    (events: InputEvent[]) => {
      void input({ data: { events } }).catch(() => undefined);
    },
    [input],
  );

  // Pull frames continuously while live: reuse one transit object, re-read it fresh each time.
  const loop = useCallback(async () => {
    while (running.current) {
      const r = await ask({ data: token.current ? { token: token.current } : {} });
      if (!r.ok) {
        setNote(
          r.reason === "transit" ? "Screen sharing isn't set up yet." : "Couldn't reach your bot.",
        );
        await sleep(2000);
        continue;
      }
      token.current = r.token;
      let shown = false;
      for (let i = 0; i < 6 && running.current; i++) {
        await sleep(1000);
        const f = await fetchF({ data: { token: r.token } });
        if (!f.ok) continue;
        try {
          const res = await fetch(f.url, { cache: "no-store" });
          if (!res.ok) continue;
          const blob = await res.blob();
          if (blob.size < 100) continue; // not written yet
          const url = URL.createObjectURL(blob);
          if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
          lastUrl.current = url;
          setSrc(url);
          setNote(null);
          shown = true;
          break;
        } catch {
          /* keep trying */
        }
      }
      if (!shown && running.current) setNote("Waiting for your PC… is the OG SIGNAL BOT running?");
    }
  }, [ask, fetchF]);

  useEffect(() => {
    if (live) {
      running.current = true;
      void loop();
    }
    return () => {
      running.current = false;
    };
  }, [live, loop]);

  useEffect(
    () => () => {
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    },
    [],
  );

  const onImgClick = (e: React.MouseEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const rect = img.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    send([{ t: "click", x, y, button: rightClick ? "right" : "left" }]);
    setRightClick(false);
  };

  const key = (k: ScreenKey) => send([{ t: "key", k }]);

  const sendTyped = () => {
    if (!typed) return;
    send([{ t: "text", s: typed }]);
    setTyped("");
  };

  if (q.isLoading) {
    return (
      <SettingsCard icon={<Monitor className="h-5 w-5" />} title="Remote screen" tone="slate">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking…
        </div>
      </SettingsCard>
    );
  }

  if (!hasKey) {
    return (
      <SettingsCard
        icon={<Monitor className="h-5 w-5" />}
        title="Remote screen"
        tone="slate"
        hint="See and control your bot's PC from your phone."
      >
        <p className="text-sm text-muted-foreground">
          Connect your OG SIGNAL BOT first. Once it's linked, you can view and control that PC's
          desktop from here.
        </p>
      </SettingsCard>
    );
  }

  return (
    <SettingsCard
      icon={<Monitor className="h-5 w-5" />}
      title="Remote screen"
      tone="slate"
      hint="See your bot's desktop and tap to control it. Refreshes every couple of seconds."
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {live
            ? "Live. Tap the screen to click; it refreshes as your bot sends each frame."
            : "View and control the PC where your bot runs. Only you can see it."}
        </p>
        <Button
          size="sm"
          variant={live ? "outline" : "default"}
          disabled={!ready}
          onClick={() => {
            setNote(null);
            setLive((v) => !v);
          }}
        >
          {live ? <Square className="mr-2 h-4 w-4" /> : <Play className="mr-2 h-4 w-4" />}
          {live ? "Stop" : "Start"}
        </Button>
      </div>

      {!ready && (
        <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Screen sharing isn't set up yet.
        </p>
      )}

      {live && (
        <div className="mt-3 space-y-3">
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-black">
            {src ? (
              // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
              <img
                src={src}
                alt="Your PC's screen"
                onClick={onImgClick}
                className="block w-full cursor-crosshair select-none"
                draggable={false}
              />
            ) : (
              <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> {note || "Connecting to your PC…"}
              </div>
            )}
          </div>

          {src && note && <p className="text-xs text-muted-foreground">{note}</p>}

          {/* controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={rightClick ? "default" : "outline"}
              onClick={() => setRightClick((v) => !v)}
              title="Next tap is a right-click"
            >
              <MousePointerClick className="mr-1.5 h-4 w-4" />
              {rightClick ? "Right-click: on" : "Right-click"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => send([{ t: "scroll", x: 0.5, y: 0.5, dy: -3 }])}
            >
              Scroll ↑
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => send([{ t: "scroll", x: 0.5, y: 0.5, dy: 3 }])}
            >
              Scroll ↓
            </Button>
            <Button size="sm" variant="outline" onClick={() => key("esc")}>
              Esc
            </Button>
            <Button size="sm" variant="outline" onClick={() => key("backspace")}>
              ⌫
            </Button>
            <Button size="sm" variant="outline" onClick={() => key("win")}>
              ⊞ Win
            </Button>
          </div>

          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              sendTyped();
            }}
          >
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type on the PC…"
              className="h-9"
            />
            <Button type="submit" size="sm" disabled={!typed}>
              Type
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => key("enter")}
              title="Enter"
            >
              <CornerDownLeft className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}
    </SettingsCard>
  );
}
