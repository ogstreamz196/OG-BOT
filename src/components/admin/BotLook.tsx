import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getBotLook, setBotPhoto } from "@/lib/bot-hub.functions";
import { squareJpeg } from "@/lib/bot-photo";
import { screensFor, type ChatScreen } from "@/lib/bot-screens";

type Look = Awaited<ReturnType<typeof getBotLook>>;
const lookKey = (id: string) => ["bot-look", id];

/** How one bot looks in Telegram. Asked once and kept for five minutes: it rarely changes. */
export function useBotLook(id: string, on: boolean) {
  const load = useServerFn(getBotLook);
  return useQuery({
    queryKey: lookKey(id),
    queryFn: () => load({ data: { bot: id } }),
    enabled: on,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** The bot's picture, or its first letter, with a dot for how it's doing. */
export function BotAvatar({
  name,
  photo,
  state,
  big = false,
}: {
  name: string;
  photo?: string | null;
  state?: "good" | "careful" | "off";
  big?: boolean;
}) {
  return (
    <span className={cn("relative block shrink-0", big ? "h-20 w-20" : "h-12 w-12")}>
      {photo ? (
        <img
          src={photo}
          alt=""
          width={big ? 80 : 48}
          height={big ? 80 : 48}
          className="h-full w-full rounded-full border border-border object-cover"
        />
      ) : (
        <span
          aria-hidden
          className={cn(
            "grid h-full w-full place-items-center rounded-full border border-border bg-primary/15 font-display font-bold text-primary",
            big ? "text-3xl" : "text-lg",
          )}
        >
          {name.trim().charAt(0).toUpperCase() || "?"}
        </span>
      )}
      {state && (
        <span
          aria-hidden
          className={cn(
            "absolute bottom-0 right-0 rounded-full border-2 border-card",
            big ? "h-4 w-4" : "h-3.5 w-3.5",
            state === "good"
              ? "bg-emerald-500"
              : state === "careful"
                ? "bg-amber-500"
                : "bg-muted-foreground",
          )}
        />
      )}
    </span>
  );
}

/** The picture at the top of a bot's panel, with the button that changes it. */
export function BotPicture({
  id,
  name,
  state,
  on,
}: {
  id: string;
  name: string;
  state: "good" | "careful" | "off";
  on: boolean;
}) {
  const look = useBotLook(id, on);
  const send = useServerFn(setBotPhoto);
  const qc = useQueryClient();
  const pick = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (jpeg: string) => send({ data: { bot: id, jpeg } }),
    onSuccess: async () => {
      toast.success(`${name} has its new picture`);
      setChosen(null);
      await qc.invalidateQueries({ queryKey: lookKey(id) });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "The picture wasn't changed"),
  });
  const shown = chosen ? `data:image/jpeg;base64,${chosen}` : look.data?.photo;
  return (
    <div className="flex items-center gap-4">
      <BotAvatar name={name} photo={shown} state={state} big />
      <div className="min-w-0 flex-1 space-y-2">
        <input
          ref={pick}
          type="file"
          accept="image/*"
          className="sr-only"
          aria-label={`Choose a picture for ${name}`}
          tabIndex={-1}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              setChosen(await squareJpeg(file));
            } catch {
              toast.error("That picture couldn't be read. Try another.");
            }
          }}
        />
        {chosen ? (
          <>
            <p className="text-sm">Use this picture? Everyone on Telegram sees it straight away.</p>
            <div className="flex flex-wrap gap-2">
              <Button
                className="min-h-11"
                disabled={save.isPending}
                onClick={() => save.mutate(chosen)}
              >
                {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Use this picture
              </Button>
              <Button
                variant="outline"
                className="min-h-11"
                disabled={save.isPending}
                onClick={() => setChosen(null)}
              >
                Cancel
              </Button>
            </div>
          </>
        ) : look.data && !look.data.canSetPhoto ? (
          <p className="text-sm text-muted-foreground">
            {on
              ? "This bot's picture is changed in BotFather: it isn't connected here with its own token."
              : "Its picture shows once the bot answers."}
          </p>
        ) : (
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!look.data}
            onClick={() => pick.current?.click()}
          >
            <Camera className="mr-2 h-4 w-4" /> Change picture
          </Button>
        )}
      </div>
    </div>
  );
}

const keyClass =
  "min-w-0 flex-1 break-words rounded-lg border border-border bg-muted px-2 py-2 text-center text-xs font-medium";

function Rows({ rows }: { rows: string[][] }) {
  return (
    <div className="space-y-1.5">
      {rows.map((row, i) => (
        <div key={i} className="flex gap-1.5">
          {row.map((text) => (
            <span key={text} className={keyClass}>
              {text}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function Screen({ s }: { s: ChatScreen }) {
  return (
    <li className="space-y-2 rounded-xl border border-border bg-background p-3">
      <p className="text-xs text-muted-foreground">
        <strong className="text-foreground">{s.title}</strong> · {s.who}
      </p>
      {s.says && (
        <p className="w-fit max-w-full whitespace-pre-line break-words rounded-2xl rounded-bl-sm bg-card px-3 py-2 text-sm">
          {s.says}
        </p>
      )}
      {s.buttons && <Rows rows={s.buttons} />}
      {s.bar && (
        <div className="border-t border-border pt-2">
          <Rows rows={s.bar} />
        </div>
      )}
    </li>
  );
}

/** What people see in a chat with the bot: its "/" menus and menu button from Telegram, then its buttons. */
export function BotChatPreview({
  id,
  name,
  role,
  on,
}: {
  id: string;
  name: string;
  role?: string;
  on: boolean;
}) {
  const look = useBotLook(id, on);
  const screens = screensFor(id, role);
  if (!on)
    return (
      <p className="text-sm text-muted-foreground">
        Its menus show here once the bot answers Telegram.
      </p>
    );
  if (look.isLoading)
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Asking Telegram what {name} shows…
      </p>
    );
  if (!look.data)
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-muted-foreground">
          Its menus couldn't be read.
        </p>
        <Button variant="outline" className="min-h-11" onClick={() => void look.refetch()}>
          Try again
        </Button>
      </div>
    );
  const d: Look = look.data;
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">Menu button, beside the message box</h4>
        <p className="break-words text-sm text-muted-foreground">
          {d.menuButton.kind === "web_app"
            ? `"${d.menuButton.text}" opens ${d.menuButton.url}`
            : d.menus.length
              ? 'Opens the "/" menu below'
              : "Telegram's standard button. It has no menu set"}
        </p>
      </section>
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">The "/" menu, live from Telegram</h4>
        {d.menus.length === 0 && (
          <p className="text-sm text-muted-foreground">{name} has no "/" menu.</p>
        )}
        {d.menus.map((m) => (
          <div key={m.where} className="rounded-xl border border-border bg-background p-3">
            <p className="mb-2 text-xs text-muted-foreground">{m.where}</p>
            <ul className="space-y-1.5 text-sm">
              {m.commands.map((c) => (
                <li key={c.command} className="flex gap-2">
                  <span className="shrink-0 font-mono text-primary">/{c.command}</span>
                  <span className="min-w-0 break-words text-muted-foreground">{c.description}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">Buttons in the chat</h4>
        {screens.length ? (
          <ul className="space-y-2">
            {screens.map((s) => (
              <Screen key={`${s.title}-${s.who}`} s={s} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            {name} adds its buttons to each reply as it goes, so there's no fixed set to show.
          </p>
        )}
        {screens.length > 0 && (
          <p className="text-xs text-muted-foreground">
            These are the buttons written into the bot. Telegram only reports the "/" menus.
          </p>
        )}
      </section>
    </div>
  );
}
