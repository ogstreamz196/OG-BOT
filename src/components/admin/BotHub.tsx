import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  Bot,
  Download,
  Layers,
  Loader2,
  Pencil,
  Plug,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import { AdminSection } from "./AdminSection";
import { BotAvatar, BotChatPreview, BotPicture, useBotLook } from "./BotLook";
import { TelegramFleetPanel } from "./TelegramFleetPanel";
import { TelegramGroupsPanel } from "./TelegramGroupsPanel";
import {
  exportBots,
  getBotHub,
  removeFleetBot,
  restoreBots,
  setBotAdmin,
  testBot,
  updateBot,
  updateBotFace,
} from "@/lib/bot-hub.functions";
import { fleetAction } from "@/lib/telegram-fleet.functions";

const KEY = ["bot-hub"];
type Hub = Awaited<ReturnType<typeof getBotHub>>;
type Face = Hub["main"];
type Role = "trade" | "assistant" | "copy";
const JOBS: Record<Role, string> = {
  trade: "Trade signals",
  assistant: "Custom assistant",
  copy: "Copy trading",
};
const MIN = 12;

/** Every bot on one page. OG Messenger's Bots tab shows this same page, so the two can't differ. */
export function BotHub() {
  const load = useServerFn(getBotHub);
  const hub = useQuery({ queryKey: KEY, queryFn: () => load(), refetchInterval: 30_000 });
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const phone = useIsMobile();
  if (hub.isLoading)
    return (
      <p role="status" className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Asking Telegram about your bots…
      </p>
    );
  if (hub.error?.message === "Forbidden")
    return (
      <AdminSection title="For the Boss">
        <p role="alert" className="text-sm text-muted-foreground">
          This account can't manage the bots.
        </p>
        <Button asChild className="mt-3 min-h-11">
          <Link to="/">Go Home</Link>
        </Button>
      </AdminSection>
    );
  if (!hub.data)
    return (
      <AdminSection title="Bots couldn't load">
        <p role="alert" className="text-sm text-muted-foreground">
          Check your connection, then try again.
        </p>
        <Button className="mt-3 min-h-11" onClick={() => void hub.refetch()}>
          Try again
        </Button>
      </AdminSection>
    );
  const d = hub.data;
  const bots: OneBot[] = [
    { id: "main", name: "OG B0T", job: "Runs the groups and members' chats", face: d.main },
    { id: "trade", name: "OG Trade Bot", job: "Makes the signals", face: d.trade },
    ...d.workers.map((w) => ({
      id: w.id,
      name: w.name,
      job: JOBS[w.role],
      face: w.face,
      worker: w,
    })),
  ];
  const open = bots.find((b) => b.id === picked);
  return (
    <div className="space-y-6">
      <Sheet open={!!open} onOpenChange={(on) => !on && setPicked(null)}>
        {open && (
          <SheetContent
            side={phone ? "bottom" : "right"}
            className={
              phone
                ? "max-h-[90dvh] space-y-5 overflow-y-auto rounded-t-2xl bg-popover px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 backdrop-blur-xl"
                : "w-full space-y-5 overflow-y-auto bg-popover backdrop-blur-xl sm:max-w-xl"
            }
          >
            <SheetTitle className="pr-8 font-display text-xl">{open.name}</SheetTitle>
            <SheetDescription className="sr-only">
              Its picture, settings and what it shows in a chat
            </SheetDescription>
            <BotPicture
              id={open.id}
              name={open.name}
              state={stateOf(open).dot}
              on={open.face.answering}
            />
            <BotRow {...open} />
            <div className="border-t border-border pt-4">
              <BotChatPreview
                id={open.id}
                name={open.name}
                role={open.worker?.role}
                on={open.face.answering}
              />
            </div>
          </SheetContent>
        )}
      </Sheet>
      <AdminSection
        flush
        icon={<Bot className="h-5 w-5 text-primary" />}
        title="Your bots"
        subtitle="Changes here and in OG BOT Messenger are the same settings"
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {bots.map((b) => (
            <BotCard key={b.id} bot={b} onOpen={() => setPicked(b.id)} />
          ))}
          {d.external.map((e) => (
            <li key={e.name} className="flex gap-3 rounded-xl border border-border p-3">
              <BotAvatar name={e.name} />
              <div className="min-w-0">
                <p className="font-semibold">{e.name}</p>
                <p className="text-sm text-muted-foreground">{e.job}</p>
                <p className="mt-1 text-xs text-muted-foreground">Settings are kept in {e.home}</p>
              </div>
            </li>
          ))}
        </ul>
        <Button variant="outline" className="mt-2 min-h-11" onClick={() => setAdding(!adding)}>
          <Plug className="mr-2 h-4 w-4" /> {adding ? "Close" : "Add a bot, groups and tokens"}
        </Button>
      </AdminSection>
      {adding && (
        <>
          <TelegramFleetPanel />
          <TelegramGroupsPanel />
        </>
      )}
      <Backup />
      <Admins hub={d} />
      <AdminSection
        flush
        icon={<Layers className="h-5 w-5 text-primary" />}
        title={`Your systems (${d.systems.length})`}
        subtitle="Made, or being made"
      >
        <ul className="divide-y divide-border">
          {d.systems.map((s) => (
            <li key={s.name} className="flex items-start justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold">{s.name}</p>
                <p className="text-muted-foreground">{s.what}</p>
                <p className="break-words text-xs text-muted-foreground">
                  {s.where} · {s.bots.length ? `Bots: ${s.bots.join(", ")}` : "No bot"}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs capitalize">
                {s.status}
              </span>
            </li>
          ))}
        </ul>
      </AdminSection>
    </div>
  );
}

type OneBot = {
  id: string;
  name: string;
  job: string;
  face: Face;
  worker?: Hub["workers"][number];
};

/** One line for how a bot is doing, and the colour of its dot. */
function stateOf({ face, worker }: Pick<OneBot, "face" | "worker">) {
  const text = worker && !worker.enabled ? "Switched off" : (face.problem ?? "Working");
  const dot: "good" | "careful" | "off" =
    text === "Working" ? "good" : text === "Switched off" ? "off" : "careful";
  return { text, dot };
}

/** A bot as a card, like an app: its picture, what it does and how it's doing. Tap for the rest. */
function BotCard({ bot, onOpen }: { bot: OneBot; onOpen: () => void }) {
  const look = useBotLook(bot.id, bot.face.answering);
  const { text, dot } = stateOf(bot);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${bot.name}: ${text}. Open`}
        className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BotAvatar name={bot.name} photo={look.data?.photo} state={dot} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{bot.name}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {bot.face.username ? `@${bot.face.username}` : bot.job}
          </span>
          <span
            className={
              dot === "good"
                ? "block text-sm text-emerald-500"
                : dot === "off"
                  ? "block text-sm text-muted-foreground"
                  : "block text-sm text-amber-500"
            }
          >
            {text}
            {bot.face.waiting > 0 && !text.includes("waiting")
              ? ` · ${bot.face.waiting} waiting`
              : ""}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Runs one job, says how it went, and reads everything again. */
function useJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (j: { run: () => Promise<unknown>; done: string; after?: () => void }) => {
      await j.run();
      return j;
    },
    onSuccess: (j) => {
      toast.success(j.done);
      j.after?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "That didn't work"),
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: KEY });
      await qc.invalidateQueries({ queryKey: ["telegram-worker-fleet"] });
      await qc.invalidateQueries({ queryKey: ["telegram-managed-groups"] });
    },
  });
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      {children}
    </label>
  );
}

function BotRow({
  id,
  name,
  job,
  face,
  worker,
}: {
  id: string;
  name: string;
  job: string;
  face: Face;
  worker?: Hub["workers"][number];
}) {
  const [open, setOpen] = useState<"" | "edit" | "remove">("");
  const act = useServerFn(fleetAction),
    test = useServerFn(testBot);
  const work = useJob();
  const { text: state, dot } = stateOf({ face, worker });
  const good = dot === "good";
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {job}
            {face.username ? ` · @${face.username}` : ""}
          </p>
          <p className={good ? "text-sm text-emerald-500" : "text-sm text-amber-500"}>
            {state}
            {face.waiting > 0 && !state.includes("waiting") ? ` · ${face.waiting} waiting` : ""}
          </p>
          {face.answering && face.readsAllGroupMessages !== null && (
            <p className="text-xs text-muted-foreground">
              In groups:{" "}
              {face.readsAllGroupMessages
                ? "sees every message"
                : "sees only commands and replies, unless it's an admin"}
              {face.canBeAddedToGroups === null
                ? ""
                : face.canBeAddedToGroups
                  ? " · anyone can add it to a group"
                  : " · can't be added to groups"}
            </p>
          )}
        </div>
        {worker && (
          <Switch
            aria-label={`${name} on or off`}
            checked={worker.enabled}
            disabled={work.isPending}
            onCheckedChange={(on) =>
              work.mutate({
                run: () => act({ data: { id, action: on ? "enable" : "disable" } }),
                done: `${name} is ${on ? "on" : "off"}`,
              })
            }
          />
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          aria-expanded={open === "edit"}
          onClick={() => setOpen(open === "edit" ? "" : "edit")}
        >
          <Pencil className="mr-2 h-4 w-4" /> Settings
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={work.isPending || !face.answering}
          onClick={() =>
            work.mutate({ run: () => test({ data: { bot: id } }), done: "Sent to your own chat" })
          }
        >
          <Send className="mr-2 h-4 w-4" /> Test to me
        </Button>
        {worker && (
          <>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={work.isPending || !worker.enabled}
              onClick={() =>
                work.mutate({
                  run: () => act({ data: { id, action: "connect" } }),
                  done: `${name} reconnected`,
                })
              }
            >
              <RefreshCw className="mr-2 h-4 w-4" /> Reconnect
            </Button>
            <Button
              variant="outline"
              className="min-h-11 text-destructive"
              aria-expanded={open === "remove"}
              onClick={() => setOpen(open === "remove" ? "" : "remove")}
            >
              <Trash2 className="mr-2 h-4 w-4" /> Remove
            </Button>
          </>
        )}
      </div>
      {open === "edit" && (
        <Edit id={id} face={face} worker={worker} work={work} onDone={() => setOpen("")} />
      )}
      {open === "remove" && worker && <Remove id={id} name={name} work={work} />}
    </div>
  );
}

function Edit({
  id,
  face,
  worker,
  work,
  onDone,
}: {
  id: string;
  face: Face;
  worker?: Hub["workers"][number];
  work: ReturnType<typeof useJob>;
  onDone: () => void;
}) {
  const save = useServerFn(updateBot),
    saveFace = useServerFn(updateBotFace);
  const [f, setF] = useState({
    name: worker?.name ?? "",
    role: worker?.role ?? ("assistant" as Role),
    instructions: worker?.instructions ?? "",
    about: face.about,
    description: face.description,
  });
  const faceChanged = f.about !== face.about || f.description !== face.description;
  return (
    <form
      className="space-y-3 rounded-xl border border-border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        work.mutate({
          run: async () => {
            if (worker)
              await save({
                data: { id, name: f.name, role: f.role, instructions: f.instructions },
              });
            if (faceChanged)
              await saveFace({ data: { bot: id, about: f.about, description: f.description } });
          },
          done: "Saved",
          after: onDone,
        });
      }}
    >
      {worker && (
        <>
          <Field label="Name">
            <Input
              value={f.name}
              minLength={2}
              maxLength={60}
              required
              onChange={(e) => setF({ ...f, name: e.target.value })}
            />
          </Field>
          <Field label="Job">
            <select
              className="min-h-11 w-full rounded-md border border-input bg-background px-3"
              value={f.role}
              onChange={(e) => setF({ ...f, role: e.target.value as Role })}
            >
              {Object.entries(JOBS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Instructions">
            <Textarea
              value={f.instructions}
              maxLength={2000}
              onChange={(e) => setF({ ...f, instructions: e.target.value })}
            />
          </Field>
        </>
      )}
      {face.answering && (
        <>
          <Field label="Line on its Telegram profile">
            <Input
              value={f.about}
              maxLength={120}
              onChange={(e) => setF({ ...f, about: e.target.value })}
            />
          </Field>
          <Field label="What people read before they press Start">
            <Textarea
              value={f.description}
              maxLength={512}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          </Field>
        </>
      )}
      <Button
        type="submit"
        className="min-h-11"
        disabled={work.isPending || (!worker && !faceChanged)}
      >
        Save
      </Button>
    </form>
  );
}

function Remove({ id, name, work }: { id: string; name: string; work: ReturnType<typeof useJob> }) {
  const remove = useServerFn(removeFleetBot);
  const [typed, setTyped] = useState("");
  return (
    <form
      className="space-y-3 rounded-xl border border-destructive/50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        work.mutate({
          run: async () => {
            const { stuck } = await remove({ data: { id, typedName: typed } });
            if (stuck.length)
              toast.warning(
                `${name} couldn't leave ${stuck.join(", ")}. Take it out there in Telegram.`,
              );
          },
          done: `${name} removed`,
        });
      }}
    >
      <p className="text-sm">
        This disconnects {name}, makes it leave your Telegram groups and deletes its settings and
        token here. The bot itself isn't deleted from Telegram. Save a backup with tokens first if
        you may want it back: a restore doesn't put it back in the groups, so you'd add it there
        again.
      </p>
      <Field label={`Type ${name} to confirm`}>
        <Input value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      </Field>
      <Button
        type="submit"
        variant="destructive"
        className="min-h-11"
        disabled={typed.trim() !== name || work.isPending}
      >
        Remove {name}
      </Button>
    </form>
  );
}

function Backup() {
  const save = useServerFn(exportBots),
    restore = useServerFn(restoreBots);
  const work = useJob();
  const [tokens, setTokens] = useState(false);
  const [pass, setPass] = useState(""),
    [again, setAgain] = useState("");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [filePass, setFilePass] = useState("");
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof restoreBots>> | null>(null);
  const bad = tokens && (pass.length < MIN || pass !== again);
  const words = {
    same: "no change",
    change: "will change",
    add: "will be added",
    needs_token: "needs its token: add it by hand",
  };
  const put = (apply: boolean) =>
    work.mutate({
      run: async () =>
        setPlan(await restore({ data: { file: file!.text, passphrase: filePass || null, apply } })),
      done: apply ? "Restore finished" : "Checked. Nothing has changed yet",
    });
  return (
    <AdminSection
      flush
      icon={<Download className="h-5 w-5 text-primary" />}
      title="Backup"
      subtitle="Every bot's settings in one file"
    >
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">In the file:</strong> worker bots' names, jobs,
          instructions and on/off, their groups, and the copy settings to read.{" "}
          <strong className="text-foreground">Not in it:</strong> the tokens of OG B0T and OG Trade
          Bot, anything about the CoDUB and PRINTME3D bots, chats, members or trades.
        </p>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <Switch checked={tokens} onCheckedChange={setTokens} /> Add the worker bots' tokens,
          locked with a passphrase
        </label>
        {tokens && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={`Passphrase, ${MIN} characters or more`}>
              <Input
                type="password"
                autoComplete="new-password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </Field>
            <Field label="Type it again">
              <Input
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={(e) => setAgain(e.target.value)}
              />
            </Field>
            <p className="text-sm text-amber-500 sm:col-span-2">
              Nobody can open the tokens without it, and it isn't saved anywhere.
            </p>
          </div>
        )}
        <Button
          className="min-h-11 w-full sm:w-auto"
          disabled={bad || work.isPending}
          onClick={() =>
            work.mutate({
              run: async () => {
                const { file: text } = await save({ data: { passphrase: tokens ? pass : null } });
                const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
                const a = document.createElement("a");
                a.href = url;
                a.download = `og-bots-${new Date().toISOString().slice(0, 10)}${tokens ? "-with-locked-tokens" : ""}.json`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 60_000);
              },
              done: "Backup saved to your downloads",
              after: () => {
                setPass("");
                setAgain("");
              },
            })
          }
        >
          <Download className="mr-2 h-4 w-4" /> Export all bot settings
        </Button>
        <div className="space-y-3 border-t border-border pt-4">
          <Field label="Restore from a backup file">
            <Input
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                setPlan(null);
                setFile(f ? { name: f.name, text: await f.text() } : null);
              }}
            />
          </Field>
          {file && (
            <>
              <Field label="Its passphrase, if it has tokens">
                <Input
                  type="password"
                  autoComplete="off"
                  value={filePass}
                  onChange={(e) => {
                    setFilePass(e.target.value);
                    setPlan(null);
                  }}
                />
              </Field>
              <Button
                variant="outline"
                className="min-h-11"
                disabled={work.isPending || (!!filePass && filePass.length < MIN)}
                onClick={() => put(false)}
              >
                <Upload className="mr-2 h-4 w-4" /> Show what would change
              </Button>
            </>
          )}
          {plan && (
            <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
              <ul className="space-y-1">
                {plan.steps.map((s) => (
                  <li key={s.botId}>
                    <strong>{s.name}</strong>: {plan.applied ? "checked" : words[s.action]}
                    {s.changes.length ? ` (${s.changes.join(", ")})` : ""}
                  </li>
                ))}
              </ul>
              {plan.problems.map((p) => (
                <p key={p} className="text-amber-500">
                  {p}
                </p>
              ))}
              {!plan.applied && (
                <>
                  <p className="text-muted-foreground">
                    Its groups are switched back on too. No bot is removed and no trading setting is
                    touched.
                  </p>
                  <Button className="min-h-11" disabled={work.isPending} onClick={() => put(true)}>
                    Restore now
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </AdminSection>
  );
}

function Admins({ hub }: { hub: Hub }) {
  const set = useServerFn(setBotAdmin);
  const work = useJob();
  const [id, setId] = useState(""),
    [name, setName] = useState("");
  const [sure, setSure] = useState<number | null>(null);
  return (
    <AdminSection
      flush
      icon={<ShieldCheck className="h-5 w-5 text-primary" />}
      title="Who runs the bots"
      subtitle="By Telegram account number. Full rights include Copy Trader B0T's trading buttons, which act on real trades"
    >
      <ul className="divide-y divide-border text-sm">
        <li className="py-3">
          <strong>The Boss</strong> · everything
        </li>
        {hub.admins.map((a) => (
          <li key={a.telegramId} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0 break-words">
              <strong>{a.name || "No name"}</strong> · {a.telegramId}
            </span>
            {hub.boss && (
              <Button
                variant="outline"
                className="min-h-11 text-destructive"
                disabled={work.isPending}
                onClick={() =>
                  sure === a.telegramId
                    ? work.mutate({
                        run: () => set({ data: { ...a, on: false } }),
                        done: "Rights removed",
                        after: () => setSure(null),
                      })
                    : setSure(a.telegramId)
                }
              >
                {sure === a.telegramId ? "Tap again to remove" : "Remove"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {hub.boss && (
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            work.mutate({
              run: () => set({ data: { telegramId: Number(id), name, on: true } }),
              done: "Rights given",
              after: () => {
                setId("");
                setName("");
              },
            });
          }}
        >
          <Field label="Telegram account number">
            <Input
              inputMode="numeric"
              pattern="[0-9]{5,15}"
              required
              value={id}
              onChange={(e) => setId(e.target.value.trim())}
            />
          </Field>
          <Field label="Name, as a note">
            <Input maxLength={64} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button
            type="submit"
            className="min-h-11 sm:col-span-2"
            disabled={work.isPending || !/^\d{5,15}$/.test(id)}
          >
            Give full rights over the bots
          </Button>
        </form>
      )}
    </AdminSection>
  );
}
