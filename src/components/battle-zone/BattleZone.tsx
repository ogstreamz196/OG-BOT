// Battle Zone (SUB-APPS/battle-zone): agree to the rules, then trade clean cusses with OG B0T. The rules and every
// check run on the server (battle-zone.server.ts); this only shows what it's given.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MoreVertical, Music2, ShieldCheck, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { ArenaComposer, ArenaFrame, ArenaMessage, ArenaTyping } from "@/components/battle/Arena";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { askAge, useAge } from "@/hooks/use-age";
import { useAuth } from "@/hooks/use-auth";
import { useFillViewport } from "@/hooks/use-fill-viewport";
import { useProfile } from "@/hooks/use-profile";
import { useSettings } from "@/hooks/use-settings";
import {
  forgetZoneFacts,
  getZone,
  joinBattleZone,
  listZoneBlocks,
  postZoneLine,
  reportZoneLine,
  setZoneBlock,
} from "@/lib/battle-zone.functions";
import type { ZoneLine, ZoneMe, ZoneState } from "@/lib/battle-zone.server";
import {
  ZONE_LINE_MAX,
  ZONE_NAME_MAX,
  ZONE_REASONS,
  ZONE_RULES,
  ZONE_STOP_TEXT,
} from "@/lib/battle-zone-rules";

const KEY = "battle-zone";
const OPENER =
  "What do they call you, what do you do, and what are you useless at? I need material.";

export function BattleZone() {
  const { user } = useAuth();
  const { band, ready } = useAge();
  const load = useServerFn(getZone);
  const { data, isError, refetch } = useQuery({
    queryKey: [KEY, user?.id, band],
    queryFn: () => load(),
    enabled: !!user && ready,
    refetchInterval: (q) => (q.state.data?.state === "open" ? 6_000 : false),
  });

  if (isError && !data)
    return (
      <Notice title="Couldn't load Battle Zone">
        <Button className="min-h-11" onClick={() => void refetch()}>
          Try again
        </Button>
      </Notice>
    );
  if (!data)
    return (
      <Notice title="Loading Battle Zone…">
        <Loader2 className="mx-auto h-6 w-6 animate-spin" aria-hidden />
      </Notice>
    );
  if (data.state === "closed")
    return <Notice title="Opening soon">Battle Zone isn't open yet. Check back soon.</Notice>;
  if (data.state === "adults")
    return band ? (
      <Notice title="Not available">Battle Zone isn't available on this account.</Notice>
    ) : (
      <Notice title="One question first">
        <p>We need your date of birth before you can go in.</p>
        <Button className="mt-4 min-h-11" onClick={askAge}>
          Continue
        </Button>
      </Notice>
    );
  if (data.state === "suspended")
    return (
      <Notice title="You're out for now">
        <p>
          Your messages broke the Battle Zone rules
          {data.until
            ? `, so you can't play until ${new Date(data.until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.`
            : ", so you can't play here any more."}
        </p>
        <p className="mt-2">
          Think we got it wrong? Email{" "}
          <a className="underline" href="mailto:ogbot196@gmail.com">
            ogbot196@gmail.com
          </a>
          .
        </p>
      </Notice>
    );
  if (data.state === "join") return <JoinCard />;
  return <Room me={data.me} lines={data.lines} />;
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-10 max-w-md px-4 text-center text-muted-foreground" role="status">
      <h1 className="font-display text-2xl font-black text-foreground">{title}</h1>
      <div className="mt-3 text-sm">{children}</div>
    </div>
  );
}

/** The rules, a name and one choice. Also used later to change the name and the choice. */
function JoinCard({ me, onDone }: { me?: ZoneMe; onDone?: () => void }) {
  const qc = useQueryClient();
  const join = useServerFn(joinBattleZone);
  const [name, setName] = useState(me?.name ?? "");
  const [targetOk, setTargetOk] = useState(me?.targetOk ?? false);
  const [agreed, setAgreed] = useState(!!me);
  const [problem, setProblem] = useState("");
  const save = useMutation({
    mutationFn: () => join({ data: { name, agreed, targetOk } }),
    onSuccess: (r) => {
      if (!r.ok) return setProblem(r.message);
      void qc.invalidateQueries({ queryKey: [KEY] });
      onDone?.();
    },
    onError: (e) => setProblem((e as Error).message),
  });

  return (
    <form
      className={me ? "space-y-5" : "mx-auto mt-6 max-w-lg space-y-5 px-4"}
      onSubmit={(e) => {
        e.preventDefault();
        setProblem("");
        save.mutate();
      }}
    >
      {me ? null : (
        <div>
          <h1 className="font-display text-3xl font-black uppercase">Battle Zone</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            You against OG B0T, a robot with an answer for everything. Clean cusses only.
          </p>
        </div>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="zone-name">What should OG B0T call you?</Label>
        <Input
          id="zone-name"
          value={name}
          maxLength={ZONE_NAME_MAX}
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
          className="h-12 text-base"
        />
        <p className="text-xs text-muted-foreground">
          A first name or nickname. Everyone in the room sees it, so never your full name.
        </p>
      </div>
      <label className="flex min-h-11 items-start gap-3 rounded-xl border border-border bg-card/60 p-3 text-sm">
        <Checkbox
          checked={targetOk}
          onCheckedChange={(v) => setTargetOk(v === true)}
          className="mt-0.5"
        />
        <span>
          <span className="font-bold">OG B0T can cuss me back</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            He'll joke about your comebacks and what you tell him about yourself, in front of the
            room. Leave it off and he keeps the jokes about himself. Change it any time.
          </span>
        </span>
      </label>
      {me ? null : (
        <section className="rounded-xl border border-border bg-card/60 p-3 text-sm">
          <h2 className="flex items-center gap-2 font-bold">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> The rules
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            {ZONE_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <label className="mt-3 flex min-h-11 items-start gap-3 border-t border-border pt-3">
            <Checkbox
              checked={agreed}
              onCheckedChange={(v) => setAgreed(v === true)}
              className="mt-0.5"
            />
            <span>
              I agree to these rules and the{" "}
              <Link to="/terms" className="font-bold underline">
                Terms of Use
              </Link>
              .
            </span>
          </label>
        </section>
      )}
      {problem ? (
        <p role="alert" className="text-sm font-semibold text-rose-300">
          {problem}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        className="min-h-12 w-full font-black"
        disabled={save.isPending || !agreed || name.trim().length < 2}
      >
        {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {me ? "Save" : "Enter Battle Zone"}
      </Button>
    </form>
  );
}

function Room({ me, lines }: { me: ZoneMe; lines: ZoneLine[] }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const post = useServerFn(postZoneLine);
  const { ref, height, pin } = useFillViewport<HTMLDivElement>(0);
  const feed = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [stopped, setStopped] = useState("");
  const [offer, setOffer] = useState(false);
  const [report, setReport] = useState<ZoneLine | null>(null);
  const [panel, setPanel] = useState(false);

  const send = useMutation({
    mutationFn: (content: string) => post({ data: { content } }),
    onSuccess: (r, content) => {
      if (!r.ok) return setStopped(r.message);
      setText((t) => (t.trim() === content ? "" : t));
      setOffer(r.offerTrack);
      qc.setQueriesData<ZoneState>({ queryKey: [KEY, user?.id] }, (old) =>
        old?.state === "open"
          ? {
              ...old,
              lines: [
                ...old.lines.filter((l) => l.id !== r.line.id && l.id !== r.reply.id),
                r.line,
                r.reply,
              ],
            }
          : old,
      );
      void qc.invalidateQueries({ queryKey: [KEY] });
    },
    onError: (e) => setStopped((e as Error).message || ZONE_STOP_TEXT.unsure),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if (!content || send.isPending) return;
    setStopped("");
    send.mutate(content);
  }

  // Follow the newest line unless they've scrolled up to read.
  const last = lines.at(-1)?.id;
  const atEnd = useRef(true);
  useEffect(() => {
    const el = feed.current;
    if (el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [last, offer, send.isPending, height]);

  return (
    <div
      ref={ref}
      className="flex flex-col overflow-hidden"
      style={
        pin
          ? { position: "fixed", top: pin.top, left: 0, right: 0, height: pin.height, zIndex: 60 }
          : { height: height ?? "70dvh" }
      }
    >
      <ArenaFrame>
        <header className="flex min-h-12 items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
          <h1 className="font-display text-base font-black uppercase">
            {me.name} <span className="ar-silver">v</span> OG B0T
          </h1>
          <div className="flex gap-1.5">
            <TrackButton />
            <button
              type="button"
              className="ar-icon-btn flex gap-1.5 px-3"
              onClick={() => setPanel(true)}
            >
              <UserRound className="h-4 w-4" aria-hidden />
              <span>You</span>
            </button>
          </div>
        </header>

        <div className="relative min-h-0 flex-1">
          <div
            ref={feed}
            className="ar-feed ar-feed--fill"
            onScroll={(e) => {
              const el = e.currentTarget;
              atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
          >
            {lines.length === 0 ? (
              <ArenaMessage kind="bot" mine={false} name="OG B0T" time="" content={OPENER} />
            ) : null}
            {lines.map((l) => (
              <ArenaMessage
                key={l.id}
                kind={l.role}
                mine={l.mine}
                name={l.name}
                time={new Date(l.at).toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                content={l.content}
                menu={l.mine ? null : <LineMenu line={l} onReport={() => setReport(l)} />}
              />
            ))}
            {offer ? <TrackOffer onLater={() => setOffer(false)} /> : null}
          </div>
        </div>

        {send.isPending ? <ArenaTyping label="Checking it, then OG B0T gets his turn…" /> : null}
        {stopped ? (
          <p role="alert" className="ar-white px-3 pb-1 text-sm font-semibold">
            {stopped}
          </p>
        ) : null}
        <ArenaComposer
          value={text}
          onChange={setText}
          onSubmit={submit}
          pending={send.isPending}
          maxLength={ZONE_LINE_MAX}
          placeholder="Your comeback, at OG B0T only…"
        />
        <p className="ar-silver px-3 pb-1.5 text-center text-xs">
          OG B0T is an AI. Every message is checked before it shows.
        </p>
      </ArenaFrame>

      <ReportDialog line={report} onClose={() => setReport(null)} />
      <Dialog open={panel} onOpenChange={setPanel}>
        <DialogContent className="max-h-[85dvh] max-w-md bg-popover overflow-y-auto">
          <DialogHeader>
            <DialogTitle>You in Battle Zone</DialogTitle>
            <DialogDescription>
              Your name, what OG B0T may joke about, and who you've blocked.
            </DialogDescription>
          </DialogHeader>
          <JoinCard me={me} onDone={() => setPanel(false)} />
          <Knows me={me} />
          <Blocked />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LineMenu({ line, onReport }: { line: ZoneLine; onReport: () => void }) {
  const qc = useQueryClient();
  const block = useServerFn(setZoneBlock);
  async function blockPlayer() {
    try {
      await block({ data: { userId: line.userId!, on: true } });
      toast.success(`Blocked. You won't see ${line.name} again.`);
      void qc.invalidateQueries({ queryKey: [KEY] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Report or block: ${line.name}'s message`}
        className="ar-bubble-menu"
      >
        <MoreVertical className="h-4 w-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem className="min-h-11" onSelect={onReport}>
          {line.userId ? "Report message or player" : "Report this AI message"}
        </DropdownMenuItem>
        {line.userId ? (
          <DropdownMenuItem
            className="min-h-11 text-destructive"
            onSelect={() => void blockPlayer()}
          >
            Block {line.name}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ReportDialog({ line, onClose }: { line: ZoneLine | null; onClose: () => void }) {
  const qc = useQueryClient();
  const report = useServerFn(reportZoneLine);
  const [about, setAbout] = useState<"line" | "player">("line");
  const [busy, setBusy] = useState(false);
  useEffect(() => setAbout("line"), [line?.id]);

  async function send(reason: string) {
    if (!line) return;
    setBusy(true);
    try {
      await report({ data: { lineId: line.id, about, reason } });
      toast.success("Reported. It's gone from your screen and we'll look at it within 24 hours.");
      void qc.invalidateQueries({ queryKey: [KEY] });
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!line} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-sm overflow-y-auto bg-popover">
        <DialogHeader>
          <DialogTitle>What's wrong with it?</DialogTitle>
          <DialogDescription>
            {line ? `“${line.content.slice(0, 120)}”` : ""} The person isn't told who reported them.
          </DialogDescription>
        </DialogHeader>
        {line?.userId ? (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="What are you reporting?">
            {(["line", "player"] as const).map((v) => (
              <Button
                key={v}
                type="button"
                variant={about === v ? "default" : "outline"}
                aria-pressed={about === v}
                className="min-h-11"
                onClick={() => setAbout(v)}
              >
                {v === "line" ? "This message" : `The player`}
              </Button>
            ))}
          </div>
        ) : null}
        <div className="grid gap-1.5">
          {ZONE_REASONS.map((r) => (
            <Button
              key={r}
              type="button"
              variant="outline"
              className="min-h-11 justify-start"
              disabled={busy}
              onClick={() => void send(r)}
            >
              {r}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Everything OG B0T has kept, in plain sight, each one deletable. */
function Knows({ me }: { me: ZoneMe }) {
  const qc = useQueryClient();
  const forget = useServerFn(forgetZoneFacts);
  async function drop(id: string | null) {
    try {
      await forget({ data: { id } });
      void qc.invalidateQueries({ queryKey: [KEY] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <section className="border-t border-border pt-4">
      <h2 className="font-bold">What OG B0T knows about you</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Picked up from what you say in here. He uses it for comebacks and for your diss track.
      </p>
      {me.facts.length ? (
        <>
          <ul className="mt-2 space-y-1">
            {me.facts.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-card/60 pl-3 text-sm"
              >
                <span className="min-w-0 break-words py-1">{f.fact}</span>
                <button
                  type="button"
                  aria-label={`Delete: ${f.fact}`}
                  className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-destructive"
                  onClick={() => void drop(f.id)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <Button variant="ghost" className="mt-1 min-h-11" onClick={() => void drop(null)}>
            Delete everything
          </Button>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Nothing yet.</p>
      )}
    </section>
  );
}

function Blocked() {
  const qc = useQueryClient();
  const list = useServerFn(listZoneBlocks);
  const block = useServerFn(setZoneBlock);
  const { data } = useQuery({ queryKey: [KEY, "blocks"], queryFn: () => list() });
  if (!data?.length) return null;
  return (
    <section className="border-t border-border pt-4">
      <h2 className="font-bold">Blocked players</h2>
      <ul className="mt-2 space-y-1">
        {data.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
            {p.name}
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() =>
                void block({ data: { userId: p.id, on: false } })
                  .then(() => qc.invalidateQueries({ queryKey: [KEY] }))
                  .catch((e: Error) => toast.error(e.message))
              }
            >
              Unblock
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const openTrack = { to: "/library", hash: "create" } as const;

function TrackButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="ar-icon-btn flex gap-1.5 px-3"
      onClick={() => void navigate(openTrack)}
    >
      <Music2 className="h-4 w-4" aria-hidden />
      <span>My diss track</span>
    </button>
  );
}

/** OG B0T's offer: a track about them, from what they told him, paid with the O.G CA$H they already have. */
function TrackOffer({ onLater }: { onLater: () => void }) {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { data: settings } = useSettings();
  const cost = settings?.coins_per_full_unlock ?? 5;
  const balance = profile?.coin_balance ?? 0;
  const enough = balance >= cost;
  return (
    <div
      className="mx-auto my-3 w-full max-w-sm rounded-2xl border border-primary/50 bg-card/90 p-4 text-sm"
      data-testid="zone-track-offer"
    >
      <p className="font-bold">I've got enough on you for a diss track.</p>
      <p className="mt-1 text-muted-foreground">
        A full song about you, from what you've told me. Clean, private, and you see the words that
        go in first. {cost} O.G CA$H, you have {balance}.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button className="min-h-11" disabled={!enough} onClick={() => void navigate(openTrack)}>
          {enough ? "Make it" : `Need ${cost - balance} more`}
        </Button>
        <Button variant="outline" className="min-h-11" onClick={onLater}>
          Not now
        </Button>
      </div>
    </div>
  );
}
