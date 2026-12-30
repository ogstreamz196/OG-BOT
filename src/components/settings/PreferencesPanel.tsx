import { useEffect, useState } from "react";
import { SlidersHorizontal, Minus, Plus, Crown } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { clampFoulLevel, FOUL_LEVEL_MAX, FOUL_LEVEL_NAMES } from "@/lib/foul-level";
import { Button } from "@/components/ui/button";
import {
  useFoulIntensity,
  useFoulLevel,
  useFoulMouth,
  useSetFoulIntensity,
  useSetFoulMouth,
} from "@/hooks/use-foul-mouth";
import { useRole } from "@/hooks/use-role";
import { useAuth } from "@/hooks/use-auth";
import { askAge, useAge, useSavagePass } from "@/hooks/use-age";
import { SavagePassButton } from "@/components/age/SavagePassButton";
import {
  useDisplayPrefs,
  useSetDisplayPrefs,
  clampScale,
  type Density,
} from "@/hooks/use-display-prefs";
import { useAura, type AuraLevel } from "@/hooks/use-aura";
import { Segmented, SettingRow, SettingsCard } from "./SettingsCard";

/**
 * Every setting a member can change, in one card. Only settings the app
 * actually uses live here: OG Bot's language (saved to the account), alerts
 * (the device's own permission), and how the app looks (saved to the account).
 */
/** Same scale as the song wizard's swearing slider (user_preferences.foul_intensity). */
export const FOUL_LEVELS = ["Clean", "Mild", "Spicy", "Savage"] as const;

export function PreferencesPanel() {
  const { user } = useAuth();
  const { foulMouth, isLoading } = useFoulMouth();
  const setFoulMouth = useSetFoulMouth();
  const foulLevel = useFoulLevel();
  // Where the thumb is while it's being dragged; saved when they let go.
  const [dragLevel, setDragLevel] = useState<number | null>(null);
  const shownLevel = dragLevel ?? foulLevel.level;
  const { intensity } = useFoulIntensity();
  const setIntensity = useSetFoulIntensity();
  const { isVip: proOrTrial, isDev } = useRole();
  // Same as the server's foulAllowed: PRO, trial, free access, the Boss and developers.
  const age = useAge();
  const pass = useSavagePass(age.savage);
  const isVip = proOrTrial || isDev || pass;
  const display = useDisplayPrefs();
  const setDisplay = useSetDisplayPrefs();
  const aura = useAura();

  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">("unsupported");
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  useEffect(() => {
    if (typeof Notification !== "undefined") setNotifPerm(Notification.permission);
    navigator.storage
      ?.persisted?.()
      .then(setStoragePersisted)
      .catch(() => {});
  }, []);

  async function allowNotifications() {
    if (typeof Notification === "undefined") return;
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
      toast.success(res === "granted" ? "Alerts are on" : "Alerts kept off");
    } catch {
      /* noop */
    }
  }

  async function keepOffline() {
    try {
      const v = (await navigator.storage?.persist?.()) ?? false;
      setStoragePersisted(v);
      toast.success(v ? "Your library stays saved on this device" : "Your browser said no");
    } catch {
      toast.error("Couldn't turn that on here");
    }
  }

  function reshowPrompt() {
    try {
      localStorage.removeItem(`og:perms:asked:${user?.id ?? ""}`);
      toast.success("You'll see the permissions prompt again next visit");
    } catch {
      /* noop */
    }
  }

  const STEP = 0.05;
  const scalePct = Math.round(display.textScale * 100);
  const bump = (d: number) => setDisplay.mutate({ textScale: clampScale(display.textScale + d) });

  return (
    <SettingsCard
      icon={<SlidersHorizontal className="h-5 w-5" />}
      title="App preferences"
      hint="How OG B0T talks and how the app looks. Changes save as soon as you tap them."
      tone="orange"
    >
      {age.ready && !age.band && !age.phone && (
        <SettingRow label="18 or over?" hint="Sets which version of OG B0T you get.">
          <Button size="sm" className="min-h-11" onClick={askAge}>
            Choose
          </Button>
        </SettingRow>
      )}

      {age.savage && (
        <SettingRow
          label="Savage mode (foul mouth)"
          hint={
            isVip ? (
              "On: OG B0T swears at you. Off: he still insults you, but keeps it clean."
            ) : (
              <>
                PRO only.{" "}
                <Link
                  to="/buy-coins"
                  search={{ flow: "vip" } as never}
                  className="font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Unlock with OG B0T PRO
                </Link>
              </>
            )
          }
        >
          {!isVip && <Crown className="h-4 w-4 text-coin" aria-hidden />}
          <Switch
            aria-label="Foul Mouth"
            checked={isVip && foulMouth}
            disabled={!isVip || isLoading || setFoulMouth.isPending}
            onCheckedChange={(v) => setFoulMouth.mutate(v)}
          />
        </SettingRow>
      )}
      {age.savage && !isVip && <SavagePassButton />}

      {age.savage && isVip && foulMouth && foulLevel.ready && (
        <SettingRow
          label={`How savage: ${FOUL_LEVEL_NAMES[shownLevel - 1]}`}
          hint="How hard OG B0T cusses you back. It starts savage and only gets worse."
        >
          <Slider
            aria-label="How savage OG B0T is with you"
            aria-valuetext={FOUL_LEVEL_NAMES[shownLevel - 1]}
            className="w-32 py-3 [&_[role=slider]]:h-6 [&_[role=slider]]:w-6 [&_[role=slider]]:border-2 [&_[role=slider]]:border-white [&_[role=slider]]:bg-primary"
            min={1}
            max={FOUL_LEVEL_MAX}
            step={1}
            value={[shownLevel]}
            disabled={foulLevel.isLoading}
            onValueChange={([v]) => setDragLevel(clampFoulLevel(v))}
            onValueCommit={([v]) =>
              foulLevel.save.mutate(clampFoulLevel(v), { onSettled: () => setDragLevel(null) })
            }
          />
        </SettingRow>
      )}

      {age.explicitSongs && (
        <Segmented<string>
          label="Language in your songs"
          value={String(intensity)}
          onChange={(v) => setIntensity.mutate(Number(v))}
          options={FOUL_LEVELS.map((label, i) => ({ value: String(i), label }))}
        />
      )}

      <SettingRow
        label="Alerts on this device"
        hint={
          notifPerm === "granted"
            ? "On. We'll ping you when a song is ready."
            : notifPerm === "denied"
              ? "Blocked. Turn them on in your browser or phone settings."
              : notifPerm === "unsupported"
                ? "This device doesn't support alerts."
                : "Get a ping when your song is ready."
        }
      >
        {notifPerm === "granted" ? (
          <span className="text-xs font-semibold text-primary">On</span>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={allowNotifications}
            disabled={notifPerm !== "default"}
          >
            Turn on
          </Button>
        )}
      </SettingRow>

      <SettingRow label="Text size" hint="Saved to your account, used on every device.">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label="Smaller text"
          disabled={display.textScale <= 0.85 || setDisplay.isPending}
          onClick={() => bump(-STEP)}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <button
          type="button"
          className="w-11 text-center text-sm font-semibold tabular-nums"
          title="Reset to 100%"
          aria-label={`Text size ${scalePct}%. Tap to reset.`}
          onClick={() => setDisplay.mutate({ textScale: 1 })}
        >
          {scalePct}%
        </button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label="Bigger text"
          disabled={display.textScale >= 1.5 || setDisplay.isPending}
          onClick={() => bump(STEP)}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </SettingRow>

      <Segmented<Density>
        label="Spacing"
        value={display.density}
        onChange={(v) => setDisplay.mutate({ density: v })}
        options={[
          { value: "compact", label: "Tight" },
          { value: "comfortable", label: "Normal" },
          { value: "spacious", label: "Roomy" },
        ]}
      />

      <Segmented<AuraLevel>
        label="Red glow"
        value={aura.level}
        onChange={(v) => aura.setLevel(v)}
        options={[
          { value: "off", label: "Off" },
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" },
        ]}
      />

      <details className="group rounded-xl border border-border bg-background/40 p-3 text-sm">
        <summary className="cursor-pointer select-none font-medium text-muted-foreground group-open:text-foreground">
          More
        </summary>
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-medium leading-tight">Keep my library on this device</p>
              <p className="text-xs text-muted-foreground">
                {storagePersisted
                  ? "On. Your browser won't clear it."
                  : "Stops your browser clearing saved tracks."}
              </p>
            </div>
            {storagePersisted ? (
              <span className="shrink-0 text-xs font-semibold text-primary">On</span>
            ) : (
              <Button size="sm" variant="outline" onClick={keepOffline}>
                Turn on
              </Button>
            )}
          </div>
          <button
            type="button"
            onClick={reshowPrompt}
            className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
          >
            Show the permissions prompt again
          </button>
        </div>
      </details>
    </SettingsCard>
  );
}
