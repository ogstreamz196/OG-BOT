import { useQuery, useQueryClient } from "@tanstack/react-query";
import { sendError } from "@/lib/battle-feed";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Eraser, MoreVertical } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getGuestBattleExtras,
  listGuestBattleMessages,
  postGuestBattleMessage,
} from "@/lib/community.functions";
import {
  ArenaComposer,
  ArenaEmpty,
  ArenaFailed,
  ArenaFrame,
  ArenaHeader,
  ArenaMessage,
  ArenaRanks,
  ArenaRoastOfDay,
  ArenaTyping,
  heatTier,
} from "@/components/battle/Arena";
import { guestAdultPass } from "@/hooks/use-age";
import { guestId as deviceGuestId } from "@/lib/guest-id";

const CLEARED_KEY = "og-guest-cleared-at";
const HIDDEN_KEY = "og-bz-hidden";

function useGuestId() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => setId(deviceGuestId()), []);
  return id;
}

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

/**
 * Guest 0G F0RUM: the same room members get (purse, ranks, bank, roast of
 * the day, clear my history), minus the Go Private toggle. Guests get 5
 * roasts before sign-up, see history only from their first line, and their
 * winnings follow them into their new account.
 */
export function GuestBattle({ onNeedAccount }: { onNeedAccount: () => void }) {
  const guestId = useGuestId();
  const qc = useQueryClient();
  const listFn = useServerFn(listGuestBattleMessages);
  const postFn = useServerFn(postGuestBattleMessage);
  const extrasFn = useServerFn(getGuestBattleExtras);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  // Their line on its way: shown at once, until the room has the saved one.
  const [outgoing, setOutgoing] = useState("");
  const [showBoard, setShowBoard] = useState(false);
  const [lastEarned, setLastEarned] = useState<number | null>(null);
  const [coinBurst, setCoinBurst] = useState(0);
  const [clearedAt, setClearedAt] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [showRoast, setShowRoast] = useState(true);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setClearedAt(readLocal(CLEARED_KEY));
    try {
      const raw = readLocal(HIDDEN_KEY);
      if (raw) setHiddenIds(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* ignore */
    }
  }, []);

  const {
    data,
    isLoading,
    isError: loadFailed,
    refetch: reload,
  } = useQuery({
    queryKey: ["guest-battle", guestId],
    queryFn: () => listFn({ data: { guestId: guestId!, pass: guestAdultPass() ?? "" } }),
    enabled: !!guestId,
    refetchInterval: 8000,
  });
  const { data: extras, isLoading: extrasLoading } = useQuery({
    queryKey: ["guest-battle-extras"],
    queryFn: () => extrasFn({ data: { guestId: guestId!, pass: guestAdultPass() ?? "" } }),
    enabled: !!guestId,
    staleTime: 60_000,
  });

  const remaining = data?.remaining ?? 1;
  const myName = data?.myName ?? "";
  // Give guests a heads-up as they near the free limit, so the sign-up wall
  // isn't a surprise. Only once they're actually running low.
  const lowHint =
    remaining > 0 && remaining <= 2
      ? `${remaining} free cuss${remaining === 1 ? "" : "es"} left`
      : "";
  const pendingCoins = ((data?.pendingTenths ?? 0) / 10).toFixed(2);
  const messages = useMemo(
    () =>
      (data?.messages ?? []).filter(
        (m) => !hiddenIds.has(m.id) && (!clearedAt || m.created_at > clearedAt),
      ),
    [data?.messages, hiddenIds, clearedAt],
  );

  // Follow new lines only while the guest is at the bottom (or just sent one),
  // so scrolling up to read older roasts isn't yanked back down.
  const atBottom = useRef(true);
  useEffect(() => {
    if (!atBottom.current && !sending) return;
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages.length, sending, outgoing]);

  // Automatically prompt sign-in once the guest limit is reached,
  // after a short beat so the bot's last comeback is seen.
  // Depends on the count alone: the room polls, and every poll or parent
  // re-render used to restart the timer.
  const needAccountRef = useRef(onNeedAccount);
  needAccountRef.current = onNeedAccount;
  const spent = !!data && data.remaining <= 0;
  useEffect(() => {
    if (!spent) return;
    const t = setTimeout(() => needAccountRef.current(), 2500);
    return () => clearTimeout(t);
  }, [spent]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!guestId || !text.trim() || sending) return;
    if (remaining <= 0) return onNeedAccount();
    const content = text.trim();
    setSending(true);
    setOutgoing(content);
    setText("");
    atBottom.current = true;
    // Not sent: give the words back, unless they've typed something new.
    const giveBack = () => setText((cur) => (cur.trim() ? cur : content));
    try {
      const res = await postFn({ data: { guestId, content, pass: guestAdultPass() ?? "" } });
      if (!res.ok) {
        giveBack();
        if (res.reason === "limit") onNeedAccount();
        else toast("OG B0T's swamped — try again in a minute.");
      } else {
        const earned = res.award?.earnedTenths ?? 0;
        if (earned > 0) {
          setLastEarned(earned);
          setCoinBurst((k) => k + 1);
          window.setTimeout(() => setLastEarned(null), 2500);
        }
        // The sign-in prompt is driven solely by the remaining<=0 effect below,
        // so a spent guest isn't nudged to sign up twice.
      }
      await qc.invalidateQueries({ queryKey: ["guest-battle", guestId] });
    } catch (err) {
      giveBack();
      toast.error(sendError(err));
    } finally {
      setOutgoing("");
      setSending(false);
    }
  }

  function bank() {
    if ((data?.pendingTenths ?? 0) > 0) {
      toast(`Join free to bank your ${pendingCoins} OG`, {
        description: "Your winnings and your chat come with you.",
      });
    } else {
      toast("Nothing to bank yet", { description: "Land harder disses to build up a reward." });
    }
    onNeedAccount();
  }

  function clearMine() {
    if (
      !window.confirm(
        "Clear your 0G F0RUM history? Only your view is cleared — nobody else is affected.",
      )
    ) {
      return;
    }
    const now = new Date().toISOString();
    writeLocal(CLEARED_KEY, now);
    setClearedAt(now);
    toast.success("Your chat history is cleared — only for you.");
  }

  function hideMsg(id: string) {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      writeLocal(HIDDEN_KEY, JSON.stringify([...next].slice(-500)));
      return next;
    });
    toast.success("Message hidden from your view.");
  }

  const roast = extras?.roast ?? null;
  const rows = extras?.rows ?? [];

  return (
    <section id="battle" className="flex min-h-0 flex-1 flex-col overflow-hidden font-sans">
      {/* Same arena as the members' 0G F0RUM, without the Go Private toggle. */}
      <ArenaFrame>
        <ArenaHeader
          className="pr-10"
          subtitle={
            (myName ? `Live battle · you're ${myName}` : "Live battle · everyone can see") +
            (lowHint ? ` · ${lowHint}` : "")
          }
          thinking={sending}
          purse={`${pendingCoins} OG`}
          earned={lastEarned}
          coinBurstKey={coinBurst}
          ranksOpen={showBoard}
          onToggleRanks={() => setShowBoard((v) => !v)}
          onBank={bank}
          menu={
            <DropdownMenu>
              <DropdownMenuTrigger aria-label="Battle options" className="ar-icon-btn">
                <MoreVertical className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {roast ? (
                  <DropdownMenuItem onSelect={() => setShowRoast((v) => !v)}>
                    {showRoast ? "Hide cuss of the day" : "Show cuss of the day"}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={clearMine}>
                  <Eraser className="mr-2 h-4 w-4" /> Clear my history (only for me)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
        {roast && showRoast ? (
          <ArenaRoastOfDay name={roast.displayName} content={roast.content} />
        ) : null}
        {showBoard ? <ArenaRanks loading={extrasLoading} rows={rows} /> : null}

        <div
          ref={scroller}
          className="ar-feed"
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
        >
          {loadFailed && !data ? (
            <ArenaFailed onRetry={() => void reload()} />
          ) : isLoading || !guestId || (messages.length === 0 && !outgoing) ? (
            <ArenaEmpty loading={isLoading || !guestId} />
          ) : (
            messages.map((m) => {
              const isBot = m.role === "bot";
              return (
                <ArenaMessage
                  key={m.id}
                  kind={isBot ? "bot" : "user"}
                  mine={m.mine}
                  name={isBot ? "OG B0T" : m.display_name || "OG member"}
                  time={m.created_at ? time(m.created_at) : ""}
                  content={m.content}
                  vip={!isBot && m.vip}
                  vipId={m.vip_id}
                  realOg={!isBot && !!m.real_og}
                  scoreTenths={isBot ? null : m.score_tenths}
                  heat={isBot ? null : heatTier(m.score_tenths)}
                  menu={
                    !m.mine && !isBot ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          aria-label="Message options"
                          className="ar-bubble-menu"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem onSelect={() => hideMsg(m.id)}>
                            Hide message
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null
                  }
                />
              );
            })
          )}
          {outgoing ? (
            <ArenaMessage
              kind="user"
              mine
              name={myName || "You"}
              time="now"
              content={outgoing}
              sending
            />
          ) : null}
        </div>

        {sending ? <ArenaTyping label="OG B0T is cooking a comeback…" /> : null}

        {remaining > 0 ? (
          <ArenaComposer
            value={text}
            onChange={setText}
            onSubmit={submit}
            pending={sending}
            disabled={!guestId}
            maxLength={400}
          />
        ) : (
          <div className="ar-console flex-col items-stretch text-center">
            <p className="ar-white text-sm font-bold">
              Join free to keep battling — your chat and your winnings come with you.
            </p>
            <button type="button" className="ar-vip-cta mt-2" onClick={onNeedAccount}>
              🔥 Join to continue
            </button>
          </div>
        )}
      </ArenaFrame>
    </section>
  );
}

function time(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}
