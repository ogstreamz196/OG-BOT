import { Capacitor } from "@capacitor/core";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  RotateCcw,
  Send,
  Square,
  History,
  MessageSquarePlus,
  Skull,
  ShieldCheck,
  Paperclip,
  Mic,
  MicOff,
  Crown,
  X,
  Loader2,
  ArrowDown,
} from "lucide-react";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { chatOgBot, type OgChatMessage } from "@/lib/og-messenger.functions";
import { StreamUnavailable, streamOgChat } from "@/lib/og-chat-stream";
import { getTradeHoldLine } from "@/lib/trade-hold.functions";
import {
  cleanTradeHistory,
  detectTradeIntent,
  holdingMessage,
  isHoldingMessage,
  signalExpiry,
  stripSignalTag,
  tagSignalExpiry,
} from "@/lib/trade-signal";
import {
  askState,
  clearAskError,
  loadThread,
  MAX_PERSISTED,
  onAnswer,
  runAsk,
  saveThread,
  stopAsk,
  threadKey,
  unanswered,
  watchAsk,
} from "@/lib/og-ask-run";
import { ogErrorMessage } from "@/lib/og-error-message";
import { DISS_DONE, DISS_MARKER, stripMarker } from "@/lib/diss-ambush";
import { cleanOnlyApp } from "@/sub-apps/current";
import { pictureIn, stripPicture } from "@/lib/og-picture";
import { OgPicture, useOgPictures } from "@/components/messenger/OgPicture";
import { askAge, useAge, useSavagePass } from "@/hooks/use-age";
import { SavagePassButton } from "@/components/age/SavagePassButton";
import { DissAmbushCard } from "@/components/messenger/DissAmbushCard";
import { transcribeOgAudio } from "@/lib/og-transcribe.functions";
import { postCommunityMessage } from "@/lib/community.functions";
import { QUICK_STARTS } from "@/lib/og-persona-public";
import { routeOgMessage } from "@/lib/og-chat-routing";
import { toast } from "sonner";
import { TypingDots } from "@/components/ui/typing-dots";
import { useAuth } from "@/hooks/use-auth";
import { useDevMode } from "@/hooks/use-dev-mode";
import { useProfile } from "@/hooks/use-profile";
import { useRole } from "@/hooks/use-role";
import { useFoulMouth, useSetFoulMouth } from "@/hooks/use-foul-mouth";
// useShareLive intentionally removed — Loner/Community is page-level now.
import { cn } from "@/lib/utils";
import {
  forgetChat,
  keepChat,
  openChatId,
  readHistory,
  setOpenChat,
  type PastChat,
} from "@/lib/og-history";
import { ASKED, syncChats, type ThreadStore } from "@/lib/og-history-sync";
import { OgHistory } from "@/components/messenger/OgHistory";
import { supabase } from "@/integrations/supabase/client";
import type { RealtimePostgresInsertPayload } from "@supabase/supabase-js";

/** Past chats in the member's account. The table is newer than the generated types. */
const threads = () => supabase.from("og_threads" as never);
const threadStore = {
  newest: () =>
    threads()
      .select("id,title,messages,updated_at")
      .order("updated_at", { ascending: false })
      .limit(ASKED),
  save: (chat) =>
    threads()
      .upsert(chat as never)
      .select("updated_at")
      .single(),
  remove: (ids) => threads().delete().in("id", ids),
} as ThreadStore;

/** Telegram-style premium font stack — SF on Apple, Segoe on Windows, Roboto on Android. */
const TELEGRAM_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", "Helvetica Neue", Helvetica, Roboto, Arial, sans-serif';
const TELEGRAM_FONT_STYLE: React.CSSProperties = {
  fontFamily: TELEGRAM_FONT_STACK,
  fontFeatureSettings: '"ss01", "cv11", "kern"',
  letterSpacing: "0",
  WebkitFontSmoothing: "antialiased",
  MozOsxFontSmoothing: "grayscale",
};
import { ogBotLogo } from "@/assets/ogbot-logo";
import { useMemberBadge } from "@/hooks/use-member-badge";

function OgAvatar({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <img
      src={size > 48 ? ogBotLogo.large : ogBotLogo.small}
      alt="OG B0T"
      width={size}
      height={size}
      className={cn(
        "rounded-full object-cover ring-0 border-0 outline-none select-none pointer-events-none",
        className,
      )}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

const SYNC_EVENT = "og-messenger:sync";
const LANG_KEY = "og-bot:language";
const OG_LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "Portuguese",
  "Hindi",
  "Urdu",
  "Punjabi",
  "Arabic",
  "Swahili",
  "Patois",
  "Yoruba",
  "Igbo",
  "Hausa",
  "German",
  "Italian",
  "Romanian",
  "Filipino",
  "Tagalog",
  "Cebuano",
  "Mandarin",
  "Japanese",
  "Korean",
  "Turkish",
  "Russian",
  "Polish",
  "Dutch",
  "Greek",
  "Thai",
  "Vietnamese",
  "Indonesian",
  "Malay",
  "Bengali",
  "Tamil",
  "Hebrew",
  "Lithuanian",
];

/** The last start-screen question sent, so reopening the chat never sends it again. */
let lastAsked = 0;

interface OgChatProps {
  /** Compact variant for the floating widget (no outer card chrome). */
  compact?: boolean;
  /** Show the header strip with toggles + clear. */
  showHeader?: boolean;
  /** Show quick-start chips on empty state. */
  showQuickStarts?: boolean;
  /** Optional seeded text to drop in the input (e.g. when opened via "With OG"). */
  seed?: string | null;
  /** A question to send straight away, once per `at`. */
  ask?: { text: string; at: number } | null;
  /** Opens the menu of past chats: a new number each time it's asked for. */
  showHistory?: number;
}

/**
 * Shared OG Bot chat surface. Used by both /messenger and the floating
 * widget. Same backend, same memory, same toggles — synced cross-surface
 * via localStorage + CustomEvent.
 */
export function OgChat({
  compact = false,
  showHeader = false,
  showQuickStarts = true,
  seed = null,
  ask = null,
  showHistory = 0,
}: OgChatProps) {
  const { user } = useAuth();
  const dev = useDevMode();
  const userId = user?.id ?? null;
  const [messages, setMessages] = useState<OgChatMessage[]>(() => loadThread(userId));
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const selfSyncRef = useRef(false);
  const chat = useServerFn(chatOgBot);
  const holdLine = useServerFn(getTradeHoldLine);
  const qc = useQueryClient();
  const { data: profile } = useProfile();
  const { foulMouth } = useFoulMouth();
  const setFoulMouth = useSetFoulMouth();

  const { isVip, isDev } = useRole();
  // Foul mouth only counts for members allowed it (PRO, trial, free access,
  // the Boss and developers: the server's foulAllowed rule) with it switched on.
  // 18+ on the website only (age-mode.ts); a Savage Pass counts too.
  const age = useAge();
  const pass = useSavagePass(age.savage);
  const canFoul = age.savage && (isVip || isDev || pass);
  const badge = useMemberBadge();
  // shareLive removed: Ask OG B0T is enforced by the page mounting OgChat.
  const postCommunity = useServerFn(postCommunityMessage);
  const transcribe = useServerFn(transcribeOgAudio);
  // Private/incognito browsers can block or throw on storage — the chosen
  // language must still work for the session, so storage is best-effort only.
  const [language, setLanguage] = useState<string>("English");
  const langLoaded = useRef(false);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      if (saved && OG_LANGUAGES.includes(saved as (typeof OG_LANGUAGES)[number]))
        setLanguage(saved);
    } catch {
      /* storage blocked in private mode */
    }
    langLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!langLoaded.current) return;
    try {
      window.localStorage.setItem(LANG_KEY, language);
    } catch {
      /* storage blocked in private mode — keep in-memory choice */
    }
  }, [language]);

  // Attachment + mic state
  const [attachment, setAttachment] = useState<{ dataUrl: string; name: string } | null>(null);
  const [vipPromoOpen, setVipPromoOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  // Leaving the chat mid-recording switches the microphone off.
  const goneRef = useRef(false);
  useEffect(() => {
    goneRef.current = false;
    return () => {
      goneRef.current = true;
      const rec = recorderRef.current;
      recorderRef.current = null;
      if (!rec) return;
      rec.onstop = null;
      if (rec.state !== "inactive") rec.stop();
      rec.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useLayoutEffect(() => {
    const composer = inputRef.current;
    if (!composer) return;
    composer.style.height = "0px";
    composer.style.height = `${Math.min(Math.max(composer.scrollHeight, 40), 128)}px`;
  }, [input]);

  useEffect(() => {
    setMessages(loadThread(userId));
  }, [userId]);

  useEffect(() => {
    saveThread(userId, messages);
  }, [messages, userId]);

  // Past chats (og-history.ts). A moment late, so a change of account can't file one person's chat under another.
  const [past, setPast] = useState<PastChat[] | null>(null);
  useEffect(() => {
    if (!userId || messages.length === 0) return;
    const t = setTimeout(
      () => keepChat(userId, openChatId(userId), messages.slice(-MAX_PERSISTED)),
      800,
    );
    return () => clearTimeout(t);
  }, [messages, userId]);
  // The account's copy: when the chat opens, when the internet is back, and a little after the last words.
  function syncPast() {
    if (!userId) return;
    void syncChats(userId, threadStore).then(() =>
      setPast((shown) => (shown ? readHistory(userId) : shown)),
    );
  }
  useEffect(() => {
    if (!userId) return;
    const go = () => void syncChats(userId, threadStore);
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [userId]);
  useEffect(() => {
    if (!userId || messages.length === 0) return;
    const t = setTimeout(() => void syncChats(userId, threadStore), 5000);
    return () => clearTimeout(t);
  }, [messages, userId]);
  /** Files the chat that's open and shows another one, or an empty one. */
  function goToChat(next: PastChat | null) {
    if (!userId) return;
    clearAskError(userId);
    lastPicture.current = undefined;
    keepChat(userId, openChatId(userId), messages.slice(-MAX_PERSISTED));
    setOpenChat(userId, next?.id ?? crypto.randomUUID());
    setMessages(next?.messages ?? []);
    setPast(null);
  }
  function deleteChat(id: string) {
    if (!userId) return;
    forgetChat(userId, id);
    if (id === openChatId(userId)) {
      setOpenChat(userId, crypto.randomUUID());
      setMessages([]);
    }
    setPast(readHistory(userId));
    syncPast();
  }
  function openHistory() {
    if (!userId) return;
    keepChat(userId, openChatId(userId), messages.slice(-MAX_PERSISTED));
    setPast(readHistory(userId));
    syncPast();
  }
  useEffect(() => {
    if (showHistory) openHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showHistory]);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== threadKey(userId) || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue);
        if (Array.isArray(parsed)) setMessages(parsed);
      } catch {
        /* ignore */
      }
    }
    function onLocal() {
      if (selfSyncRef.current) {
        selfSyncRef.current = false;
        return;
      }
      setMessages(loadThread(userId));
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener(SYNC_EVENT, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(SYNC_EVENT, onLocal);
    };
  }, [userId]);

  // Realtime: receive bot messages injected by dev (dev_send_og_message_as_bot).
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`og-messages-inbox:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "og_messages",
          filter: `user_id=eq.${userId}`,
        },
        (payload: RealtimePostgresInsertPayload<{ role: string; content: string }>) => {
          const row = payload.new;
          if (row.role !== "assistant") return;
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last && last.role === "assistant" && last.content === row.content) {
              return prev;
            }
            return [...prev, { role: "assistant", content: row.content }];
          });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Pictures he swore he'd never make turn up here when the Forge has made them.
  useOgPictures(userId, (texts) => {
    setMessages((prev) => [
      ...prev,
      ...texts
        .filter((t) => !prev.some((p) => pictureIn(p.content) === pictureIn(t)))
        .map((content) => ({ role: "assistant" as const, content })),
    ]);
  });

  // Smart auto-scroll: only stick to bottom when the user is already near it,
  // so reading older messages isn't interrupted by new replies streaming in.
  const [atBottom, setAtBottom] = useState(true);
  const [hasNew, setHasNew] = useState(false);

  const [jumpAnnounce, setJumpAnnounce] = useState("");

  function scrollToBottom(behavior: ScrollBehavior = "smooth", quiet = false) {
    const el = scrollRef.current;
    if (!el) return;
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    // Never animate while the user is typing — instant snap keeps taps responsive.
    const typing = document.activeElement === inputRef.current;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce || typing ? "auto" : behavior });
    setAtBottom(true);
    setHasNew(false);
    if (quiet) return;
    // Announce arrival + hand focus to composer so screen readers regain
    // context and keyboard users can immediately reply.
    setJumpAnnounce("Jumped to latest message");
    window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
      setJumpAnnounce("");
    }, 350);
  }

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function onScroll() {
      const target = scrollRef.current;
      if (!target) return;
      const distance = target.scrollHeight - target.scrollTop - target.clientHeight;
      const near = distance < 80;
      setAtBottom(near);
      if (near) setHasNew(false);
    }
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    // Quietly: taking the focus here would open the phone keyboard by itself.
    if (atBottom) {
      scrollToBottom("smooth", true);
    } else {
      setHasNew(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // NOTE: no programmatic focus on mount. Mobile browsers refuse to open the
  // keyboard for a focus() the user didn't trigger, but still mark the field as
  // the active element — so the user's first real tap is swallowed as a no-op.

  // Apply seeded prompt (e.g. from "With OG" CTA on /library).
  useEffect(() => {
    if (seed && seed.trim()) {
      setInput((prev) => (prev.trim() ? prev : seed));
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [seed]);

  // A question from the "Ask me anything" screen.
  useEffect(() => {
    if (!ask || !user || lastAsked === ask.at) return;
    lastAsked = ask.at;
    // Still answering the last one: keep the question ready to send instead of losing it.
    if (askState()?.busy) {
      setInput((cur) => cur || ask.text);
      return;
    }
    if (messages.length > 0) goToChat(null);
    sendText(ask.text, { forcePrivate: true, fresh: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, user]);

  // Re-render when the next live trade signal expires, so it collapses on time.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const upcoming = messages
      .map((mm) => signalExpiry(mm.content)?.getTime() ?? 0)
      .filter((t) => t > now);
    if (!upcoming.length) return;
    const wait = Math.min(Math.min(...upcoming) - Date.now() + 500, 2_000_000_000);
    const t = setTimeout(() => setNow(Date.now()), Math.max(1000, wait));
    return () => clearTimeout(t);
  }, [messages, now]);

  // The answer being written lives outside this page (og-ask-run.ts), so leaving the chat doesn't lose it.
  const run = useSyncExternalStore(watchAsk, askState, () => null);
  const mine = run && run.uid === userId ? run : null;
  const busy = !!run?.busy;
  const draft = mine?.draft ?? "";
  const cooking = !!mine?.busy;
  // Their question has no answer. Without a known reason, wait a little: another tab may still be getting it.
  const noAnswer = !cooking && unanswered(messages);
  const [patient, setPatient] = useState(true);
  useEffect(() => {
    setPatient(true);
    if (!noAnswer) return;
    const t = setTimeout(() => setPatient(false), 8000);
    return () => clearTimeout(t);
  }, [noAnswer, messages.length]);
  const waiting = noAnswer && (!!mine?.error || !patient);
  useEffect(() => {
    if (!userId) return;
    return onAnswer(userId, (content) => {
      setMessages((cur) => [...cur, { role: "assistant" as const, content }]);
      syncAfterRef.current = true;
      void qc.invalidateQueries({ queryKey: ["profile"] });
    });
  }, [userId, qc]);
  // Tell any other chat on the page once the new words are saved.
  const syncAfterRef = useRef(false);
  useEffect(() => {
    if (!syncAfterRef.current) return;
    syncAfterRef.current = false;
    selfSyncRef.current = true;
    window.dispatchEvent(new Event(SYNC_EVENT));
  }, [messages]);
  function askOg(history: OgChatMessage[], attachmentDataUrl?: string) {
    if (!userId) return;
    const input = {
      messages: cleanTradeHistory(history),
      mode,
      attachmentDataUrl,
      language,
      // The phone apps never give trading signals (store rules).
      nativeApp: Capacitor.isNativePlatform(),
      sitePersona: !cleanOnlyApp(),
    };
    lastPicture.current = attachmentDataUrl;
    void runAsk({
      uid: userId,
      send: async (onDelta, signal) => {
        try {
          return await streamOgChat(input, onDelta, signal);
        } catch (e) {
          // No stream (older server, flaky network): fall back to the normal call.
          if (signal.aborted || !(e instanceof StreamUnavailable)) throw e;
          return chat({ data: input, signal });
        }
      },
      toContent: (res) => {
        const base = (res.reply || "…") + (res.ambush ? `\n\n${DISS_MARKER}` : "");
        // Trade signals carry a hidden expiry so the chat can retire them on time.
        return res.signal_expires_at ? tagSignalExpiry(base, res.signal_expires_at) : base;
      },
      errorText: ogErrorMessage,
    });
  }
  // The picture isn't kept in the chat, so "Try again" needs the one just sent.
  const lastPicture = useRef<string | undefined>(undefined);
  function tryAgain() {
    if (busy || !waiting) return;
    askOg(messages, lastPicture.current);
  }

  // Follow the words as they're written, if they're at the bottom.
  useEffect(() => {
    if ((cooking || mine?.error) && atBottom) scrollToBottom("auto", true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooking, draft, mine?.error]);

  function sendText(text: string, opts?: { forcePrivate?: boolean; fresh?: boolean }) {
    const t = text.trim();
    const att = attachment;
    if (busy) return;
    if (!user) return toast.error("Sign in to chat with OG B0T.");

    // Ask OG B0T is ALWAYS private. The page-level Loner ↔ Community
    // toggle (in /messenger) is the single source of truth — when OgChat is
    // mounted, the user has chosen Ask OG B0T, so we ignore the legacy
    // shareLive preference here. Community posting happens in CommunityRoom.
    const target = routeOgMessage({
      text: t,
      hasAttachment: !!att,
      shareLive: false,
      forcePrivate: true,
    });

    if (target === "noop") return;

    if (target === "community") {
      // Defensive: should be unreachable now that shareLive is forced off.
      setInput("");
      setAttachment(null);
      postCommunity({ data: { content: t } })
        .then(() => {
          toast.success("Posted to the 0G F0RUM", {
            action: {
              label: "Open",
              onClick: () => {
                window.location.href = "/messenger?live=1";
              },
            },
          });
        })
        .catch((e: Error) => toast.error(e.message));
      return;
    }

    // private — free, no coin check. Images are read and discussed, never edited.
    const visibleText = t || (att ? `📎 ${att.name}` : "");
    const next = [
      ...(opts?.fresh ? [] : messages),
      { role: "user" as const, content: visibleText },
    ];
    // Trade signal: an instant "hold on" line in OG Bot's voice, so the user
    // knows the next message is the analysis. It never goes into the history.
    // No signal "hold on" line in the phone apps: they never give signals.
    const market = att || Capacitor.isNativePlatform() ? null : detectTradeIntent(t);
    setMessages(next);
    if (market) {
      // A line from the shared bank this member hasn't seen before; slotted in
      // straight after their message even if the analysis lands first.
      const tone = canFoul && foulMouth ? "foul" : "safe";
      const at = next.length;
      void holdLine({ data: { text: t, tone } })
        .then((r) => r.line)
        .catch(() => null)
        .then((line) =>
          setMessages((cur) => {
            const msg = {
              role: "assistant" as const,
              content: line ?? holdingMessage(market, tone),
            };
            return [...cur.slice(0, at), msg, ...cur.slice(at)];
          }),
        );
    }
    selfSyncRef.current = true;
    window.dispatchEvent(new Event(SYNC_EVENT));
    setInput("");
    setAttachment(null);
    askOg(next, att?.dataUrl);
  }

  function resolveAmbush(index: number, botLine: string) {
    setMessages((cur) => {
      const next = cur.map((mm, j) =>
        j === index ? { ...mm, content: mm.content.split(DISS_MARKER).join(DISS_DONE) } : mm,
      );
      next.push({ role: "assistant", content: botLine });
      selfSyncRef.current = true;
      window.dispatchEvent(new Event(SYNC_EVENT));
      return next;
    });
  }

  async function toggleFoul() {
    if (!age.savage) return askAge();
    if (!canFoul) {
      setVipPromoOpen(true);
      return;
    }
    try {
      const next = !foulMouth;
      await setFoulMouth.mutateAsync(next);
      // Toast confirmation is fired centrally by useSetFoulMouth's onSuccess
      // so every surface (messenger, settings, library) shows the same message.
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleFile(file: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      return toast.error("Only images are supported right now.");
    }
    if (file.size > 5 * 1024 * 1024) {
      return toast.error("Image too large (max 5MB).");
    }
    const dataUrl: string = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("Could not read file"));
      r.readAsDataURL(file);
    });
    setAttachment({ dataUrl, name: file.name });
  }

  async function startRecording() {
    if (recording || transcribing) return;
    if (!user) return toast.error("Sign in to use voice.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (goneRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType =
        ["audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recordChunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && recordChunksRef.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: rec.mimeType || "audio/webm" });
        recordChunksRef.current = [];
        if (blob.size < 1024) {
          toast.error("That clip was empty — try again.");
          return;
        }
        setTranscribing(true);
        try {
          const buf = await blob.arrayBuffer();
          // Browser-safe base64 encode
          let binary = "";
          const bytes = new Uint8Array(buf);
          const chunk = 0x8000;
          for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
          }
          const audioBase64 = btoa(binary);
          const res = await transcribe({ data: { audioBase64, mime: blob.type } });
          const text = res.text?.trim();
          if (text) {
            setInput((cur) => (cur ? `${cur} ${text}` : text));
            setTimeout(() => inputRef.current?.focus(), 0);
          } else {
            toast.message("Didn't catch that — try again.");
          }
        } catch (e) {
          toast.error((e as Error).message);
        } finally {
          setTranscribing(false);
        }
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch {
      toast.error("Microphone access denied.");
    }
  }

  function stopRecording() {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  const balance = profile?.coin_balance ?? 0;
  const isOut = false;
  const foulActive = canFoul && foulMouth;
  // Ask OG B0T insults as it goes; the one switch only decides the swearing (the Boss, 2026-12-28: "savage mode is always foul
  // mouth toggle").
  const mode = "og" as const;

  return (
    <div
      style={TELEGRAM_FONT_STYLE}
      className={cn(
        "flex h-full flex-col text-[13px] antialiased sm:text-sm",
        compact ? "" : "rounded-xl border border-border bg-card",
      )}
    >
      <VipFoulPromo open={vipPromoOpen} onOpenChange={setVipPromoOpen} />
      <OgHistory
        open={past !== null}
        onOpenChange={(o) => !o && setPast(null)}
        chats={past ?? []}
        current={userId && past ? openChatId(userId) : ""}
        busy={busy}
        onPick={goToChat}
        onNew={() => goToChat(null)}
        onDelete={deleteChat}
      />
      {showHeader && (
        <div
          data-testid="ogchat-header"
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 border-b border-border/60 bg-muted/20 px-2 py-1.5 sm:flex sm:px-3 sm:py-2"
        >
          {/* Foul-mouth hero toggle — the main highlight */}
          <button
            type="button"
            onClick={toggleFoul}
            disabled={setFoulMouth.isPending}
            aria-pressed={foulActive}
            aria-label="Toggle foul mouth"
            data-testid="ogchat-foulmouth-hero"
            className={cn(
              "group relative flex min-w-0 items-center justify-between gap-1.5 overflow-hidden rounded-lg border px-2 py-1 text-left shadow-sm transition-all active:scale-[0.99] disabled:opacity-50 sm:w-full sm:flex-1 sm:px-3 sm:py-1.5",
              foulActive
                ? "border-destructive bg-gradient-to-br from-destructive/25 via-destructive/15 to-destructive/10 shadow-[0_6px_24px_-8px_hsl(var(--destructive)/0.6)] hover:shadow-[0_8px_28px_-6px_hsl(var(--destructive)/0.7)]"
                : "border-border bg-card hover:border-destructive/60 hover:bg-destructive/5",
            )}
          >
            <span className="flex min-w-0 items-center gap-2 sm:gap-3">
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-md text-sm transition-transform group-hover:scale-105 sm:h-8 sm:w-8 sm:text-base",
                  foulActive
                    ? "bg-destructive text-destructive-foreground shadow-[0_0_18px_-2px_hsl(var(--destructive)/0.8)]"
                    : "bg-muted text-muted-foreground",
                )}
                aria-hidden="true"
              >
                {foulActive ? "🤬" : <Skull className="h-5 w-5" />}
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span
                  className={cn(
                    "truncate text-[0.7rem] font-bold uppercase sm:text-xs",
                    foulActive ? "text-destructive" : "text-foreground",
                  )}
                >
                  {foulActive ? "Savage mode on" : "Savage mode off"}
                </span>
              </span>
            </span>
            {/* Big visual switch */}
            <span
              className={cn(
                "relative h-5 w-9 shrink-0 rounded-full border transition-colors sm:h-6 sm:w-10",
                foulActive ? "border-destructive bg-destructive" : "border-border bg-muted",
              )}
              aria-hidden="true"
            >
              <span
                className={cn(
                  "absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-background shadow-md transition-all sm:h-4 sm:w-4",
                  foulActive ? "left-[calc(100%-1rem)] sm:left-[calc(100%-1.15rem)]" : "left-0.5",
                )}
              />
            </span>
          </button>

          {/* Secondary controls row */}
          <div
            data-testid="ogchat-controls"
            className="flex shrink-0 items-center justify-end gap-1 text-xs sm:w-[180px] sm:shrink-0 sm:flex-col sm:items-stretch sm:justify-center"
          >
            <span className="hidden items-center gap-1.5 text-muted-foreground sm:mr-auto sm:inline-flex">
              <OgAvatar size={18} />
              <span className="font-semibold">{balance} O.G CA$H</span>
            </span>
            {/* OG/Safe mode toggle removed — Foul Mouth is the single tone control. */}
            <label className="relative inline-flex h-8 items-center rounded-lg border border-amber-400/50 bg-amber-400/10 px-2 text-[0.7rem] font-bold text-amber-600 dark:text-amber-300 sm:hidden">
              🌐 {language.slice(0, 2).toUpperCase()}
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="absolute inset-0 opacity-0"
                aria-label="Reply language"
              >
                {OG_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="hidden h-8 max-w-[88px] rounded-lg border border-amber-400/50 bg-amber-400/10 px-1.5 text-[0.7rem] font-bold text-amber-600 transition hover:bg-amber-400/20 focus:outline-none focus:ring-2 focus:ring-amber-400/50 dark:text-amber-300 sm:block sm:h-auto sm:max-w-none sm:border-2 sm:px-3 sm:py-1.5 sm:text-[12px]"
              title="Reply language"
              aria-label="Reply language"
            >
              {OG_LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  🌐 {l}
                </option>
              ))}
            </select>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={openHistory}
                disabled={!user}
                className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-muted text-muted-foreground transition hover:bg-muted/80 disabled:opacity-50 sm:h-auto sm:w-auto sm:flex-1 sm:border-2 sm:px-2.5 sm:py-1.5"
                title="Your chats"
                aria-label="Your chats"
              >
                <History className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => goToChat(null)}
                disabled={!user || busy || messages.length === 0}
                className="grid h-8 w-8 place-items-center rounded-lg border border-border bg-muted text-muted-foreground transition hover:bg-muted/80 disabled:opacity-50 sm:h-auto sm:w-auto sm:flex-1 sm:border-2 sm:px-2.5 sm:py-1.5"
                title="New chat"
                aria-label="New chat"
              >
                <MessageSquarePlus className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          ref={scrollRef}
          className="flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-2 pb-2 pt-2 scroll-smooth [-webkit-overflow-scrolling:touch] sm:space-y-2.5 sm:px-3 sm:pb-4 sm:pt-3"
          style={{ touchAction: "pan-y" }}
        >
          {messages.length === 0 && (
            <div className="grid h-full place-items-center text-center">
              <div className="w-full max-w-md space-y-2 sm:space-y-4">
                <div className="relative mx-auto h-20 w-20 sm:h-32 sm:w-32">
                  <div className="absolute inset-0 rounded-full bg-primary/40 blur-[60px] animate-pulse" />
                  <div
                    aria-hidden="true"
                    className="absolute -inset-6 -z-10 opacity-80"
                    style={{
                      background:
                        "radial-gradient(45% 50% at 30% 30%, rgba(239,68,68,0.45), transparent 70%), radial-gradient(50% 55% at 70% 70%, rgba(59,130,246,0.55), transparent 70%)",
                      filter: "blur(28px)",
                    }}
                  />
                  <img
                    src={ogBotLogo.large}
                    alt="OG B0T"
                    className="relative h-full w-full rounded-full object-cover ring-4 ring-primary/40 shadow-[0_0_60px_-10px_hsl(var(--primary)/0.9)] animate-[bob_3s_ease-in-out_infinite]"
                  />
                </div>
                <div className="space-y-2">
                  <h2 className="text-lg font-extrabold sm:text-2xl">
                    Ask me <span className="text-gradient-brand">anything</span>
                  </h2>
                  <p className="text-xs text-muted-foreground sm:text-base">
                    Big or small, I'm happy to help. Private chat is free.
                  </p>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary/80">
                    {balance} O.G CA$H left
                  </p>
                </div>
                {showQuickStarts && (
                  <div className="flex flex-col items-center gap-2 pt-2">
                    <div
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-[0.7rem] font-bold uppercase tracking-wider text-primary"
                      title="Private chat — only you and OG B0T can see this"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      Private · Ask OG B0T
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {QUICK_STARTS.map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          data-testid="og-quickstart-chip"
                          data-target="private"
                          onClick={() => sendText(q.prompt, { forcePrivate: true })}
                          disabled={busy || isOut || !user}
                          className="rounded-full border-2 border-primary/40 bg-primary/10 px-4 py-1.5 text-xs font-bold text-foreground transition hover:-translate-y-0.5 hover:rotate-[-1deg] hover:border-primary hover:bg-primary/20 active:translate-y-0 disabled:opacity-40"
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
          {messages.map((msg, i) => {
            const isUser = msg.role === "user";
            const expiry = msg.role === "assistant" ? signalExpiry(msg.content) : null;
            const expired = !!expiry && expiry.getTime() <= now;
            // The "hold on" line goes once its signal has expired.
            if (isHoldingMessage(msg.content)) {
              const nextExp = signalExpiry(messages[i + 1]?.content);
              if (nextExp && nextExp.getTime() <= now) return null;
            }
            const initial = dev.isDev
              ? "D"
              : (profile?.display_name || user?.email || "Y").trim().charAt(0).toUpperCase();
            return (
              <div
                key={i}
                className={cn(
                  "flex items-end gap-1.5 motion-safe:animate-[pop_0.2s_ease-out] sm:gap-2",
                  isUser ? "flex-row-reverse" : "flex-row",
                )}
              >
                {isUser ? (
                  <div
                    className={cn(
                      "relative grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-brand text-[0.7rem] font-black text-primary-foreground shadow-glow sm:h-8 sm:w-8",
                      isVip &&
                        "ring-2 ring-amber-300 ring-offset-2 ring-offset-background shadow-[0_0_18px_rgba(251,191,36,0.55)]",
                    )}
                  >
                    {initial}
                    {isVip && (
                      <Crown
                        className="absolute -top-2 -right-1 h-4 w-4 rotate-[18deg] fill-amber-300 text-amber-500 drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]"
                        aria-label="PRO"
                      />
                    )}
                  </div>
                ) : (
                  <OgAvatar size={28} className="shrink-0 sm:h-8 sm:w-8" />
                )}
                <Message
                  from={msg.role}
                  className={cn(
                    "min-w-0 flex-1 max-w-[calc(100%-2rem)] gap-0.5 sm:max-w-[82%] lg:max-w-[74%]",
                    isUser ? "items-end" : "items-start",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 px-1.5 text-[0.7rem] font-bold uppercase",
                      isUser ? (isVip ? "text-amber-400" : "text-primary") : "text-foreground/70",
                    )}
                  >
                    {isUser ? "You" : "OG B0T"}
                    {isUser && isVip && (
                      <>
                        <Crown className="h-3 w-3 fill-amber-300 text-amber-500" />
                        <span className="text-amber-400">
                          {badge === "REAL OG" ? "REAL OG" : "PRO"}
                        </span>
                      </>
                    )}
                  </span>
                  <MessageContent
                    className={cn(
                      "break-words text-[13px] leading-[1.38] sm:text-sm",
                      isUser
                        ? isVip
                          ? "rounded-2xl rounded-br-sm whitespace-pre-wrap px-3 py-2 font-medium text-amber-50 bg-gradient-to-br from-amber-500 via-amber-600 to-yellow-700 ring-1 ring-amber-300/60"
                          : "rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-primary-foreground whitespace-pre-wrap font-medium"
                        : "w-full bg-transparent p-0 text-foreground shadow-none",
                    )}
                  >
                    {expired ? (
                      <ExpiredSignal
                        at={expiry!}
                        disabled={busy}
                        onFresh={() => {
                          const ask = [...messages.slice(0, i)]
                            .reverse()
                            .find((mm) => mm.role === "user")?.content;
                          if (ask) sendText(ask);
                        }}
                      />
                    ) : msg.role === "assistant" ? (
                      <MessageResponse className="prose-sm max-w-none prose-p:my-0.5 prose-p:leading-snug prose-ul:my-0.5 prose-ol:my-0.5 prose-headings:my-0.5 prose-code:text-primary">
                        {stripPicture(stripMarker(stripSignalTag(msg.content)))}
                      </MessageResponse>
                    ) : (
                      msg.content
                    )}
                  </MessageContent>
                  {msg.role === "assistant" && pictureIn(msg.content) && (
                    <OgPicture id={pictureIn(msg.content)!} />
                  )}
                  {msg.role === "assistant" && msg.content.includes(DISS_MARKER) && user && (
                    <DissAmbushCard
                      balance={balance}
                      history={messages.slice(0, i)}
                      userId={user.id}
                      displayName={profile?.display_name ?? null}
                      onResolve={(line) => resolveAmbush(i, line)}
                    />
                  )}
                </Message>
              </div>
            );
          })}
          {cooking && draft && (
            <div className="flex items-end gap-1.5 sm:gap-2" aria-live="polite">
              <OgAvatar size={28} className="shrink-0 sm:h-8 sm:w-8" />
              <Message
                from="assistant"
                className="min-w-0 flex-1 max-w-[calc(100%-2rem)] items-start gap-0.5 sm:max-w-[82%] lg:max-w-[74%]"
              >
                <span className="inline-flex items-center gap-1 px-1.5 text-[0.7rem] font-bold uppercase text-foreground/70">
                  OG B0T
                </span>
                <MessageContent className="w-full break-words bg-transparent p-0 text-[13px] leading-[1.38] text-foreground shadow-none sm:text-sm">
                  <MessageResponse className="prose-sm max-w-none prose-p:my-0.5 prose-p:leading-snug prose-ul:my-0.5 prose-ol:my-0.5 prose-headings:my-0.5 prose-code:text-primary">
                    {draft}
                  </MessageResponse>
                </MessageContent>
              </Message>
            </div>
          )}
          {cooking && !draft && (
            <div
              className="flex items-end gap-3"
              role="status"
              aria-live="polite"
              aria-label="OG B0T is typing"
            >
              <OgAvatar size={40} className="shrink-0 animate-pulse" />
              <div className="flex flex-col gap-1.5 min-w-[60%] max-w-[78%]">
                <span className="px-2 text-[0.7rem] font-black uppercase tracking-[0.18em] text-foreground/70 inline-flex items-center gap-1.5">
                  OG B0T
                  <span className="font-bold normal-case tracking-normal text-muted-foreground/80">
                    is typing<span className="inline-block animate-pulse">…</span>
                  </span>
                </span>
                <div className="rounded-2xl rounded-bl-sm bg-card border-2 border-border px-4 py-3 inline-flex items-center">
                  <TypingDots aria-label="OG B0T is typing" />
                </div>
                {/* Shimmering bubble skeletons — Suno-style "still cooking" placeholders */}
                <div className="space-y-1.5">
                  <div className="h-3 w-[85%] rounded-md bg-gradient-to-r from-muted via-muted/40 to-muted bg-[length:200%_100%] animate-[shimmer_1.6s_linear_infinite]" />
                  <div className="h-3 w-[70%] rounded-md bg-gradient-to-r from-muted via-muted/40 to-muted bg-[length:200%_100%] animate-[shimmer_1.6s_linear_infinite]" />
                  <div className="h-3 w-[55%] rounded-md bg-gradient-to-r from-muted via-muted/40 to-muted bg-[length:200%_100%] animate-[shimmer_1.6s_linear_infinite]" />
                </div>
                <span className="sr-only">OG B0T is generating a response</span>
              </div>
            </div>
          )}
          {waiting && (
            <div
              role="status"
              className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground"
            >
              <span className="min-w-0 flex-1">
                {mine?.error ?? "OG B0T didn't answer this one."}
              </span>
              <button
                type="button"
                onClick={tryAgain}
                disabled={busy}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-primary/50 px-4 font-bold text-foreground transition hover:bg-primary/15 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Try again
              </button>
            </div>
          )}
        </div>
        {!atBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            aria-label="Jump to latest message"
            className={cn(
              "absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-primary/40 bg-background/90 px-3.5 py-1.5 text-xs font-bold text-foreground shadow-[0_10px_30px_-10px_hsl(var(--primary)/0.6)] backdrop-blur-md transition hover:scale-105 active:scale-95",
              hasNew &&
                "border-primary bg-primary text-primary-foreground shadow-glow animate-[pop_0.25s_ease-out]",
            )}
          >
            <ArrowDown className="h-3.5 w-3.5" />
            {hasNew ? "New messages" : "Jump to latest"}
          </button>
        )}
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {jumpAnnounce}
        </div>
      </div>

      {isOut && user && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive sm:px-4">
          <span className="min-w-0 break-words font-semibold">
            You're out of O.G CA$H. Don't sweat — your balance resets to 5 tomorrow.
          </span>
          <Link
            to="/buy-coins"
            className="shrink-0 rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 font-bold uppercase tracking-wide hover:bg-destructive/20"
          >
            Top up
          </Link>
        </div>
      )}
      {user && messages.length >= 2 && !messages.some((mm) => mm.content.includes(DISS_MARKER)) && (
        <button
          type="button"
          data-testid="diss-trigger"
          onClick={() =>
            setMessages((cur) => {
              const next = [
                ...cur,
                {
                  role: "assistant" as const,
                  content: `Oh, you want smoke? I've been taking notes. 😈\n\n${DISS_MARKER}`,
                },
              ];
              selfSyncRef.current = true;
              window.dispatchEvent(new Event(SYNC_EVENT));
              return next;
            })
          }
          className="mx-3 mb-1 flex items-center justify-center gap-1.5 rounded-full border border-destructive/50 bg-destructive/10 px-3 py-1.5 text-xs font-bold text-foreground transition hover:bg-destructive/20"
        >
          ⚡ OG B0T is taking notes — turn this chat into a diss track (5 O.G CA$H)
        </button>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendText(input);
        }}
        style={{ touchAction: "manipulation" }}
        className="sticky bottom-0 z-40 border-t border-border/80 bg-card/95 px-2 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/75 sm:px-3 sm:py-2"
      >
        {attachment && (
          <div className="mb-2 rounded-xl border border-border bg-muted/40 p-2">
            <div className="flex items-center gap-2">
              <img src={attachment.dataUrl} alt="" className="h-10 w-10 rounded-md object-cover" />
              <span className="flex-1 truncate text-xs text-muted-foreground">
                {attachment.name} · ask OG B0T anything about it
              </span>
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Remove attachment"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = "";
          }}
        />
        {/* Unified composer pill — attachment | mic | textarea | send (Telegram/WhatsApp pattern) */}
        <div
          className={cn(
            "flex items-end gap-0.5 rounded-xl border border-primary/40 bg-background/80 px-1 py-1 ring-1 ring-primary/20 backdrop-blur-xl transition focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-primary/30 sm:rounded-2xl sm:px-2 sm:py-1.5",
            (isOut || !user) && "opacity-70",
          )}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!user || busy}
            aria-label="Attach image"
            title="Attach image"
            className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-white/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-40"
          >
            <Paperclip className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={recording ? stopRecording : startRecording}
            disabled={!user || busy || transcribing}
            aria-label={recording ? "Stop recording" : "Voice input"}
            aria-pressed={recording}
            title={recording ? "Stop recording" : "Voice input"}
            className={cn(
              "mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-40",
              recording
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90 animate-pulse"
                : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
            )}
          >
            {transcribing ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : recording ? (
              <MicOff className="h-5 w-5" />
            ) : (
              <Mic className="h-5 w-5" />
            )}
          </button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                sendText(input);
              }
            }}
            rows={2}
            placeholder={
              transcribing
                ? "Transcribing…"
                : recording
                  ? "Listening… tap mic to stop"
                  : isOut
                    ? "Out of O.G CA$H — top up to chat"
                    : attachment
                      ? "Ask about this image…"
                      : "Ask me anything…"
            }
            disabled={isOut || !user || transcribing}
            maxLength={2000}
            inputMode="text"
            enterKeyHint="send"
            aria-label="Ask OG B0T"
            data-testid="og-loner-composer"
            style={{ touchAction: "manipulation" }}
            className="min-h-10 max-h-32 flex-1 resize-none overflow-y-auto bg-transparent px-2 py-2.5 text-base leading-5 placeholder:text-muted-foreground/70 focus:outline-none disabled:cursor-not-allowed sm:px-2.5 sm:text-[15px]"
          />
          {cooking ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={stopAsk}
              aria-label="Stop answering"
              title="Stop"
              data-testid="og-loner-stop"
              className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-muted text-foreground transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden />
            </button>
          ) : (
            <button
              type="submit"
              // Keeps the typing box focused, so the phone keyboard stays open between messages.
              onMouseDown={(e) => e.preventDefault()}
              disabled={busy || (!input.trim() && !attachment) || isOut || !user}
              aria-label="Send message"
              title="Send"
              data-testid="og-loner-send"
              className="mb-1 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-brand text-primary-foreground shadow-[0_8px_22px_-6px_hsl(var(--primary)/0.6)] ring-1 ring-primary/40 transition hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none disabled:ring-0"
            >
              <Send className="h-5 w-5" />
            </button>
          )}
        </div>
        <p
          className="mt-1 flex items-center justify-between gap-2 px-1 text-[0.7rem] font-medium text-muted-foreground/80 sm:mt-2.5 sm:flex-wrap sm:justify-start sm:px-2 sm:text-xs"
          aria-live="polite"
        >
          {cooking ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground/90">
              <Loader2 className="h-3 w-3 animate-spin" /> Answering…
            </span>
          ) : (
            <span className="hidden sm:inline">Enter to send · Shift+Enter for newline</span>
          )}
          <span aria-hidden className="hidden sm:inline">
            ·
          </span>
          <span>
            <span className="font-bold text-foreground/90">{balance}</span> O.G CA$H left
          </span>
        </p>
      </form>
    </div>
  );
}

function VipFoulPromo({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Unlock Foul Mouth with OG B0T PRO"
      className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4 backdrop-blur-sm"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-sm rounded-2xl border-2 border-destructive/50 bg-card p-5 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-4xl" aria-hidden>
          🤬
        </div>
        <h3 className="mt-2 font-display text-lg font-black">Unlock Foul Mouth</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          OG B0T goes unfiltered — savage cussing, UK street slang, no holding back.
        </p>
        <ul className="mt-3 space-y-1 text-left text-xs text-foreground/90">
          <li>🔥 Unfiltered OG B0T persona</li>
          <li>👑 Your own OG PRO ID and gold badge</li>
          <li>⚡ Priority replies + daily 10 O.G CA$H safety net</li>
        </ul>
        <div className="mt-4 grid gap-2">
          <a
            href="/buy-coins?flow=vip"
            className="inline-flex h-11 items-center justify-center rounded-xl bg-gradient-brand font-bold text-primary-foreground"
          >
            Get OG B0T PRO · from £4.99
          </a>
          <SavagePassButton onDone={() => onOpenChange(false)} />
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 text-xs font-semibold text-muted-foreground"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}

/** What an app-chat trade signal turns into once its valid-until time passes. */
function ExpiredSignal({
  at,
  disabled,
  onFresh,
}: {
  at: Date;
  disabled: boolean;
  onFresh: () => void;
}) {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(at);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
      <span className="min-w-0 flex-1">
        ⌛ This signal expired at {time} UK time. Prices have moved, so it's been cleared.
      </span>
      <button
        type="button"
        onClick={onFresh}
        disabled={disabled}
        className="shrink-0 rounded-full border border-primary/50 px-3 py-1 font-bold text-foreground transition hover:bg-primary/15 disabled:opacity-50"
      >
        Get a fresh signal
      </button>
    </div>
  );
}
