// App notifications without Telegram (the Boss's to-do, 2026-12-05): this phone or browser asks to notify,
// then a switch for each kind (new signal, take profit, stop, my trades, days running out).
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Panel, ToggleTile } from "@/components/signals-app/ui";
import { Button } from "@/components/ui/button";
import {
  getPushSetup,
  removePushDevice,
  savePushDevice,
  setPushPrefs,
} from "@/lib/push.functions";
import { PUSH_KINDS, PUSH_LABELS, type PushKind, type PushPrefs } from "@/lib/push";

function keyBytes(base64: string): ArrayBuffer {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}

const supported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export function AppNotificationsPanel() {
  const setupFn = useServerFn(getPushSetup);
  const saveFn = useServerFn(savePushDevice);
  const removeFn = useServerFn(removePushDevice);
  const prefsFn = useServerFn(setPushPrefs);
  const qc = useQueryClient();
  const setup = useQuery({ queryKey: ["push-setup"], queryFn: () => setupFn(), staleTime: 60_000 });
  const [here, setHere] = useState<PushSubscription | null>(null);
  const [can, setCan] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<PushPrefs | null>(null);

  useEffect(() => {
    if (!supported()) return setCan(false);
    setCan(true);
    navigator.serviceWorker
      .getRegistration()
      .then((r) => r?.pushManager.getSubscription())
      .then((s) => setHere(s ?? null))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (setup.data) setPrefs(setup.data.prefs);
  }, [setup.data]);

  const turnOn = async () => {
    const key = setup.data?.publicKey;
    if (!key) return toast.error("Notifications aren't ready yet. Try again in a minute.");
    setBusy(true);
    try {
      const allowed = await Notification.requestPermission();
      if (allowed !== "granted") {
        toast("Notifications are blocked for this site. Allow them in your browser's settings.");
        return;
      }
      const reg = await registration();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const r = await saveFn({ data: { subscription: json, prefs: prefs ?? setup.data!.prefs } });
      if (!r.ok) throw new Error("save");
      setHere(sub);
      toast.success("Notifications are on for this device.");
      qc.invalidateQueries({ queryKey: ["push-setup"] });
    } catch {
      toast.error("Couldn't turn notifications on. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    if (!here) return;
    setBusy(true);
    try {
      await removeFn({ data: { endpoint: here.endpoint } });
      await here.unsubscribe().catch(() => undefined);
      setHere(null);
      toast("Notifications are off for this device.");
      qc.invalidateQueries({ queryKey: ["push-setup"] });
    } finally {
      setBusy(false);
    }
  };

  const flip = async (k: PushKind, on: boolean) => {
    if (!prefs) return;
    const next = { ...prefs, [k]: on };
    setPrefs(next);
    const r = await prefsFn({ data: { prefs: next } }).catch(() => null);
    if (!r?.ok) {
      setPrefs(prefs);
      toast.error("Couldn't save that. Try again.");
    }
  };

  return (
    <Panel>
      <h2 className="flex items-center gap-2 font-display text-lg font-black uppercase text-foreground">
        <Bell className="h-5 w-5 text-coin" /> App notifications
      </h2>
      <p className="text-xs text-muted-foreground">
        Straight to this phone or computer, no Telegram needed.
      </p>
      {can === false ? (
        <p className="mt-3 text-sm text-muted-foreground">
          This browser can't show notifications. On iPhone, add OG Signals to your Home Screen
          (Share → Add to Home Screen) and open it from there.
        </p>
      ) : setup.isLoading || can === null ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking…
        </p>
      ) : (
        <>
          <div className="mt-3">
            {here ? (
              <Button variant="secondary" className="w-full" disabled={busy} onClick={turnOff}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <BellOff className="mr-2 h-4 w-4" />}
                Turn off on this device
              </Button>
            ) : (
              <Button className="w-full" disabled={busy || !setup.data?.publicKey} onClick={turnOn}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Bell className="mr-2 h-4 w-4" />}
                Turn on notifications
              </Button>
            )}
            {!setup.data?.publicKey && (
              <p className="mt-2 text-xs text-amber-300">Notifications aren't ready yet. Check back soon.</p>
            )}
          </div>
          {prefs && (here || (setup.data?.devices ?? 0) > 0) && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {PUSH_KINDS.map((k) => (
                <ToggleTile
                  key={k}
                  label={PUSH_LABELS[k].label}
                  hint={PUSH_LABELS[k].hint}
                  on={prefs[k]}
                  onChange={(on) => flip(k, on)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
