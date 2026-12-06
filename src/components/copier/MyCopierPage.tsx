// A member's own OG SIGNAL BOT (website only): buy 30-day passes right here
// (as many as they like, each on top of their expiry; claimed free while the
// pass is free), see whether their copier is running and pause new trades,
// download the one universal zip (the same for everyone, no token inside: the bot
// shows a code and connects itself from this page, ConnectBotPanel), link Telegram,
// or (advanced) take a token and a ready config.ini instead.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSearch } from "@tanstack/react-router";
import {
  Bot,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { RingGauge } from "@/components/signals-app/art";
import { LiveBadge, Panel, PowerOrb, SignalsHero, StatTile } from "@/components/signals-app/ui";
import { ConnectBotPanel } from "@/components/copier/ConnectBotPanel";
import { SignalsTelegramPanel } from "@/components/copier/SignalsTelegramPanel";
import { AppNotificationsPanel } from "@/components/copier/AppNotificationsPanel";
import { MyBotSettingsPanel } from "@/components/copier/MyBotSettingsPanel";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { StripeCheckoutDialog } from "@/components/payments/StripeCheckoutDialog";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copy-text";
import {
  claimFreeSignalToken,
  getMyCopier,
  getMyCopierToken,
  setMyCopierPause,
} from "@/lib/copier-keys.functions";
import { createStoreItemCheckoutSession } from "@/lib/store.functions";
import { getStripeEnvironment } from "@/lib/stripe";
import { INVITE_LINK } from "@/lib/vantage-link";
import { readMe, starterBat, STARTER_NAME, ZIP_FOLDER, ZIP_NAME } from "@/lib/copier-starter";
import { zipStore } from "@/lib/zip-store";

const MAX_PASSES = 12;

/** "5s ago", "3 min ago", "2 h ago". Pure. */
function agoText(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 172_800) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} days ago`;
}

/**
 * Live bot health (the Boss's to-do, 2026-12-05): where it runs, the MT5 account, when it last checked
 * in (ticking every second), then each problem with its fix next to it.
 */
function BotHealth({
  running,
  account,
  lastSeen,
  problems,
  onRenew,
  renewing,
}: {
  running: boolean;
  account: string | null;
  lastSeen: string | null;
  problems: { problem: string; fix: string; tone: "rose" | "amber"; renew?: boolean }[];
  /** Starts the pass checkout (or the free claim); null when no pass is on sale. */
  onRenew?: (() => void) | null;
  renewing?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="mt-4 space-y-2">
      <p
        className={
          running
            ? "text-center text-sm font-semibold text-emerald-400 sm:text-left"
            : "text-center text-sm font-semibold text-muted-foreground sm:text-left"
        }
      >
        {running ? "🟢 Running on your PC" : lastSeen ? "⚪️ Not running" : "⚪️ Not connected yet"}
        {account ? ` · MT5 ${account}` : ""}
        {lastSeen ? ` · last check-in ${agoText(lastSeen, now)}` : ""}
      </p>
      {problems.length === 0 ? (
        running && (
          <p className="text-center text-xs text-muted-foreground sm:text-left">
            All good: MT5 is logged in and Algo Trading is on.
          </p>
        )
      ) : (
        <ul className="space-y-2">
          {problems.map((p) => (
            <li
              key={p.problem}
              className={
                p.tone === "rose"
                  ? "rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm"
                  : "rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
              }
            >
              <p className={p.tone === "rose" ? "font-semibold text-rose-300" : "font-semibold text-amber-300"}>
                {p.problem}
              </p>
              <p className="mt-0.5 text-muted-foreground">Fix: {p.fix}</p>
              {p.renew && onRenew && (
                <Button size="sm" className="mt-2" disabled={renewing} onClick={onRenew}>
                  {renewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Renew
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The ready zip (the Boss, 2026-12-04): the copier, its packages list, the member's config.ini with their
 * token in it, the one-click starter and a read-me, in one folder. Built in the browser, so the token never
 * sits on a server file.
 */
async function saveReadyZip(config: string) {
  const get = async (f: string) => {
    const r = await fetch(`/api/public/copier-files/${f}`);
    if (!r.ok) throw new Error("download failed");
    return r.text();
  };
  const [copier, requirements] = await Promise.all([get("og_copier.py"), get("requirements.txt")]);
  const bytes = zipStore([
    { name: `${ZIP_FOLDER}/${STARTER_NAME}`, text: starterBat() },
    { name: `${ZIP_FOLDER}/README.txt`, text: readMe() },
    { name: `${ZIP_FOLDER}/config.ini`, text: config },
    { name: `${ZIP_FOLDER}/og_copier.py`, text: copier },
    { name: `${ZIP_FOLDER}/requirements.txt`, text: requirements },
  ]);
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = ZIP_NAME;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const money = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: currency.toUpperCase() }).format(
    cents / 100,
  );

export function MyCopierPage() {
  const search = useSearch({ strict: false }) as { link?: string };
  const load = useServerFn(getMyCopier);
  const pause = useServerFn(setMyCopierPause);
  const issue = useServerFn(getMyCopierToken);
  const claim = useServerFn(claimFreeSignalToken);
  const checkout = useServerFn(createStoreItemCheckoutSession);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["my-copier"],
    queryFn: () => load(),
    refetchInterval: 15_000,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["my-copier"] });
  const toggle = useMutation({
    mutationFn: (paused: boolean) => pause({ data: { paused } }),
    onSuccess: refresh,
  });
  const [passes, setPasses] = useState(1);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const buy = useMutation({
    mutationFn: async () => {
      const pass = q.data?.pass;
      if (!pass) throw new Error("The OG SIGNAL BOT isn't on sale right now.");
      if (pass.free) return { kind: "free" as const, claimed: await claim() };
      const returnUrl = `${window.location.origin}/buy-coins/return?session_id={CHECKOUT_SESSION_ID}`;
      const r = await checkout({
        data: {
          itemId: pass.itemId,
          returnUrl,
          environment: getStripeEnvironment(),
          quantity: passes,
        },
      });
      if ("error" in r) throw new Error(r.error);
      return { kind: "card" as const, clientSecret: r.clientSecret };
    },
    onSuccess: (r) => {
      if (r.kind === "free") {
        if (r.claimed.ok) toast.success(r.claimed.message);
        else toast(r.claimed.message);
        refresh();
      } else setClientSecret(r.clientSecret);
    },
    onError: (e: Error) => toast.error(e.message || "Checkout could not start."),
  });
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const token = useMutation({ mutationFn: () => issue() });
  const c = q.data?.copier ?? null;
  const pass = q.data?.pass ?? null;
  const download = q.data?.download ?? null;
  const boss = !!q.data?.boss;
  const [zipping, setZipping] = useState(false);
  const made = token.data?.ok ? token.data : null;
  const total = useMemo(
    () => (pass && !pass.free ? money(pass.priceCents * passes, pass.currency) : null),
    [pass, passes],
  );

  const passBox = pass ? (
    <div className="space-y-3 rounded-2xl border border-emerald-500/50 bg-gradient-to-br from-emerald-500/15 to-card/80 p-5 shadow-[0_10px_40px_-20px_rgba(16,185,129,0.7)]">
      <h2 className="flex items-center gap-2 font-semibold text-foreground">
        <ShoppingBag className="h-4 w-4 text-emerald-400" />
        {pass.free ? `${pass.days} days FREE (for a limited time)` : `${pass.days}-day passes`}
      </h2>
      {pass.free ? (
        <p className="text-sm text-muted-foreground">
          Claim {pass.days} days on the house. You can claim again when 3 days or fewer are left.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {money(pass.priceCents, pass.currency)} per {pass.days} days. Buy as many as you like:
            each pass adds {pass.days} days on top of what you have left.
          </p>
          <div className="flex items-center gap-3">
            <Button
              size="icon"
              variant="secondary"
              aria-label="One pass fewer"
              disabled={passes <= 1}
              onClick={() => setPasses((n) => Math.max(1, n - 1))}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="min-w-[7rem] text-center text-sm font-semibold text-foreground">
              {passes} × {pass.days} days = {passes * pass.days} days
            </span>
            <Button
              size="icon"
              variant="secondary"
              aria-label="One pass more"
              disabled={passes >= MAX_PASSES}
              onClick={() => setPasses((n) => Math.min(MAX_PASSES, n + 1))}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}
      <Button className="w-full" disabled={buy.isPending} onClick={() => buy.mutate()}>
        {buy.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {pass.free ? `Claim ${pass.days} days free` : `Buy ${passes * pass.days} days · ${total}`}
      </Button>
    </div>
  ) : null;

  const tokenBox =
    (c && c.state !== "off") || boss ? (
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 font-semibold text-foreground">
          <KeyRound className="h-4 w-4 text-emerald-400" /> A token instead (zip with it inside)
        </h3>
        {made ? (
          <>
            <p className="text-xs text-amber-400">
              Shown once. Keep it private: it works on one PC and one MT5 account.
            </p>
            <Button
              className="w-full"
              disabled={zipping}
              onClick={async () => {
                setZipping(true);
                try {
                  await saveReadyZip(made.config);
                } catch {
                  toast.error("The download didn't work. Try again.");
                } finally {
                  setZipping(false);
                }
              }}
            >
              {zipping ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Download OG SIGNAL BOT (ready zip)
            </Button>
            <p className="text-xs text-muted-foreground">
              Unzip it, open MetaTrader 5 (logged in, Algo Trading on) and double-click{" "}
              <b>{STARTER_NAME}</b> once. It sets itself up and starts with Windows. Then start and
              stop trading from the Copy Trader B0T in Telegram.
            </p>
            <code className="block break-all rounded-lg bg-muted p-3 text-xs text-foreground">
              {made.token}
            </code>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                onClick={async () => setCopied(await copyText(made.token))}
              >
                <Copy className="mr-2 h-4 w-4" /> {copied ? "Copied" : "Copy"}
              </Button>
              <Button onClick={() => saveFile("config.ini", made.config)}>
                <Download className="mr-2 h-4 w-4" /> config.ini
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              config.ini is ready as it is (your token is in it): nothing to edit.
            </p>
          </>
        ) : confirming ? (
          <>
            <p className="text-sm text-foreground">
              {boss
                ? "Boss: your own master token, no expiry and no device limit."
                : "This makes a new token. Any copier using your old one stops until it has the new one."}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button disabled={token.isPending} onClick={() => token.mutate()}>
                {token.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Show my token
              </Button>
            </div>
          </>
        ) : (
          <Button className="w-full" onClick={() => setConfirming(true)}>
            <Download className="mr-2 h-4 w-4" /> Get my ready zip (token inside)
          </Button>
        )}
        {token.data && !token.data.ok && (
          <p className="text-sm text-rose-400">
            Couldn&apos;t make a token. Try again in a minute.
          </p>
        )}
      </div>
    ) : null;

  const pythonSetup = (
    <div className="space-y-3 text-sm">
      <Button asChild size="lg" className="w-full">
        <a href={`/api/public/copier-files/${ZIP_NAME}`} download={ZIP_NAME}>
          <Download className="mr-2 h-4 w-4" /> Download OG SIGNAL BOT (one zip)
        </a>
      </Button>
      <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
        <li>
          Install MetaTrader 5, log in (a demo account first) and turn on <b>Algo Trading</b>.
        </li>
        <li>
          Unzip it (right-click → Extract All) and double-click <b>{STARTER_NAME}</b>. It installs
          what it needs and starts with Windows.
        </li>
        <li>
          It shows a code and opens this page: press <b>Connect this PC</b>. It links itself to your
          account and binds to that PC and MT5 account. Nothing to copy or paste.
        </li>
        <li>
          Start and stop trading here or in the Copy Trader B0T. <b>Open OG Signals</b> in the
          folder brings you back to this app.
        </li>
      </ol>
      {tokenBox && (
        <details className="rounded-lg border border-border p-3">
          <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
            Advanced: use a token instead
          </summary>
          <div className="mt-3">{tokenBox}</div>
        </details>
      )}
    </div>
  );

  return (
    <DashboardShell title="OG SIGNAL BOT">
      <div className="mx-auto w-full max-w-3xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
        <SignalsHero
          seed={23}
          badge={
            <LiveBadge>
              {c?.running ? "Running" : c?.state === "active" ? "Ready" : "Windows app"}
            </LiveBadge>
          }
          title="OG Signal"
          accent="Bot"
          line="Copies every OG B0T signal into your own MetaTrader 5, on your PC or a VPS. One stop risks 2% of your balance at most (1% in high-frequency mode)."
          icon={
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-emerald-500/70 bg-emerald-500/15 sm:h-16 sm:w-16">
              <Bot className="h-7 w-7 text-emerald-300" />
            </span>
          }
          side={
            c && c.state === "active" ? (
              <div className="self-center rounded-2xl border border-emerald-500/30 bg-background/60 p-2 backdrop-blur">
                <RingGauge
                  value={Math.min(100, (c.daysLeft / 30) * 100)}
                  label={`${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"}`}
                  sub="left"
                  tone={c.daysLeft <= 3 ? "amber" : "emerald"}
                />
              </div>
            ) : undefined
          }
        />

        {(search.link || c || boss) && <ConnectBotPanel initialCode={search.link ?? null} />}

        {q.isLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : (
          <>
            {c && (
              <Panel glow={c.state === "active" ? (c.paused ? "amber" : "emerald") : "rose"}>
                <div className="flex flex-col items-center gap-4 sm:flex-row">
                  {c.state === "active" && (
                    <PowerOrb
                      on={!c.paused}
                      busy={toggle.isPending}
                      label="Copy"
                      onChange={(on) => toggle.mutate(!on)}
                    />
                  )}
                  <div className="w-full min-w-0 flex-1">
                    <p
                      className={
                        c.state === "active"
                          ? c.daysLeft <= 3
                            ? "text-center font-display text-xl font-black uppercase text-amber-300 sm:text-left"
                            : "text-center font-display text-xl font-black uppercase text-emerald-400 sm:text-left"
                          : "text-center font-display text-xl font-black uppercase text-rose-400 sm:text-left"
                      }
                    >
                      {c.state === "off"
                        ? "Your access is switched off"
                        : c.state === "expired"
                          ? "Your access has run out"
                          : `${c.daysLeft} day${c.daysLeft === 1 ? "" : "s"} of access left`}
                    </p>
                    {c.state === "active" && (
                      <p className="text-center text-xs text-muted-foreground sm:text-left">
                        Until {new Date(c.expiresAt).toLocaleDateString("en-GB")} · copy{" "}
                        {c.paused ? "off" : "on"}
                      </p>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <StatTile
                        label="Your copier"
                        value={c.running ? "Running" : c.lastSeen ? "Stopped" : "Not started"}
                        tone={c.running ? "emerald" : undefined}
                      />
                      <StatTile label="MT5 account" value={c.account ?? "–"} />
                      <StatTile
                        label="Balance last seen"
                        value={c.balance != null ? c.balance.toFixed(2) : "–"}
                      />
                      <StatTile
                        label="Copy"
                        value={c.paused ? "Off" : "On"}
                        tone={c.paused ? "amber" : "emerald"}
                      />
                    </div>
                  </div>
                </div>
                <BotHealth
                  running={c.running}
                  account={c.account}
                  lastSeen={c.lastSeen}
                  problems={c.problems ?? []}
                  onRenew={pass ? () => buy.mutate() : null}
                  renewing={buy.isPending}
                />
                <div className="mt-4 space-y-2">
                  {toggle.data && !toggle.data.ok && (
                    <p className="text-sm text-rose-400">
                      Couldn&apos;t save that. Try again in a minute.
                    </p>
                  )}
                </div>
              </Panel>
            )}

            {c && c.state !== "off" && c.settings && (
              <MyBotSettingsPanel settings={c.settings} onSaved={refresh} />
            )}

            {(c || boss) && (
              <SignalsTelegramPanel
                canCopy={c?.state === "active"}
                copyOn={!!c && !c.paused}
                busy={toggle.isPending}
                onCopy={(on) => toggle.mutate(!on)}
                copyBotLink={q.data?.telegram ?? null}
              />
            )}

            <AppNotificationsPanel />

            {c?.state === "off" ? (
              <p className="rounded-xl border border-rose-500/40 bg-rose-500/5 p-4 text-sm text-foreground">
                Your token is switched off. Message the Boss to get it back on.
              </p>
            ) : passBox ? (
              passBox
            ) : (
              !c && (
                <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
                  The OG SIGNAL BOT isn&apos;t on sale right now. Check back soon.
                </p>
              )
            )}

            {(c || boss) && (
              <div className="space-y-3 rounded-2xl border border-border bg-card/80 p-5 text-sm shadow-card">
                <h2 className="font-semibold text-foreground">Set it up (Windows PC or VPS)</h2>
                {download ? (
                  <>
                    <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
                      <li>
                        <a
                          href={download}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-400 underline"
                        >
                          <Download className="h-4 w-4" /> Download OG SIGNAL BOT for Windows
                        </a>{" "}
                        and unzip it (right-click → Extract All).
                      </li>
                      <li>
                        Open <b>OGSignalBot.exe</b>. Its wizard signs you in with your ogbot.co.uk
                        username and password, finds MetaTrader 5 (or helps you install it and open
                        a{" "}
                        <a
                          href={INVITE_LINK}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 underline"
                        >
                          Vantage
                        </a>{" "}
                        account) and asks for your MT5 login once.
                      </li>
                      <li>
                        Press <b>Start</b>. It shows your days left, and you renew here.
                      </li>
                    </ol>
                    <details className="rounded-lg border border-border p-3">
                      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
                        Advanced: run it with Python instead
                      </summary>
                      <div className="mt-3">{pythonSetup}</div>
                    </details>
                  </>
                ) : (
                  pythonSetup
                )}
                <p className="text-xs text-muted-foreground">
                  Leave it running with MT5 open. For 24/7 without your PC, use a Windows VPS (ask
                  Vantage about their free VPS offer).
                </p>
              </div>
            )}
          </>
        )}
      </div>
      <StripeCheckoutDialog
        clientSecret={clientSecret}
        onClose={() => {
          setClientSecret(null);
          refresh();
        }}
      />
    </DashboardShell>
  );
}
