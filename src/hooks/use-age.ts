import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { cleanOnlyApp, currentSubApp } from "@/sub-apps/current";
import { bandFromMeta, bandOf, savageAllowed, type AgeBand, type AgeRecord } from "@/lib/age-mode";
import { mySavagePass } from "@/lib/savage-pass.functions";

const GUEST_KEY = "og:guest-age";
const GUEST_ID = "og-guest-id";
const CHANGED = "og:guest-age-changed";
export const ASK_AGE = "og:ask-age";
/** Sent when the birthday screen closes, answered or not. */
export const AGE_CLOSED = "og:age-closed";
/** This visit's "Not now". */
export const AGE_LATER_KEY = "og:age-later";

/** Opens the birthday screen (AgeDialog). */
export const askAge = () => window.dispatchEvent(new Event(ASK_AGE));

function readGuest(): unknown {
  try {
    return JSON.parse(
      localStorage.getItem(GUEST_KEY) ?? sessionStorage.getItem(GUEST_KEY) ?? "null",
    );
  } catch {
    return null;
  }
}

/** The server's pass that lets this visitor into the 0G F0RUM, or null. Made for one visitor id, for 90 days. */
export function guestAdultPass(): string | null {
  const g = readGuest() as { adult?: unknown; pass?: unknown; id?: unknown } | null;
  try {
    if (g?.adult !== true || typeof g.pass !== "string") return null;
    if (g.id !== localStorage.getItem(GUEST_ID)) return null;
    return Number(g.pass.split(".")[0]) > Date.now() ? g.pass : null;
  } catch {
    return null;
  }
}

/** This device already has an answer. An adult's stays even once their 0G F0RUM pass has run out. */
export const answeredHere = (): boolean => bandOf(readGuest()) !== null;

/** An adult needs the pass too: without a good one they're asked again. */
function guestBand(): AgeBand | null {
  const band = bandOf(readGuest());
  const saysAdult = (readGuest() as { adult?: unknown } | null)?.adult === true;
  return saysAdult && !guestAdultPass() ? null : band;
}

/**
 * A visitor without an account: their group stays on this device. With visitOnly (the version pop-up) an under-18
 * answer lasts until the tab is closed, then they're asked again (the Boss, 2026-12-29); an adult's still stays.
 */
export function saveGuestAge(
  record: AgeRecord,
  pass: string | null,
  id: string,
  visitOnly = false,
): void {
  try {
    if (!guestBand()) {
      const store = visitOnly && !("adult" in record) ? sessionStorage : localStorage;
      store.setItem(GUEST_KEY, JSON.stringify(pass ? { ...record, pass, id } : record));
    }
  } catch {
    /* private mode: the under-18 version */
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** Which version of OG B0T this person gets (age-mode.ts). */
export function useAge() {
  const { user, loading } = useAuth();
  const guest = !user || !!user.is_anonymous;
  const [local, setLocal] = useState<AgeBand | null>(null);
  const [phone, setPhone] = useState(true);
  const [mainApp, setMainApp] = useState(true);
  const [cleanSongs, setCleanSongs] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const read = () => setLocal(guestBand());
    read();
    setPhone(cleanOnlyApp());
    setMainApp(!currentSubApp());
    setCleanSongs(!!currentSubApp()?.features.ownTracks);
    setReady(true);
    window.addEventListener(CHANGED, read);
    return () => window.removeEventListener(CHANGED, read);
  }, []);
  const band = useMemo(
    () => (guest ? local : bandFromMeta(user?.app_metadata)),
    [guest, local, user],
  );
  return {
    band,
    guest,
    /** False while it isn't known yet: show nothing 18+ until then. */
    ready: ready && !loading,
    phone,
    /** Chat and the 0G F0RUM: 18+ on the website only. */
    savage: ready && savageAllowed(band, phone),
    /** Songs: 18+ too, except in OG BOT's own phone app (Di55 TRACKZ and Roast Tracks are rated for it) and Battle Zone. */
    explicitSongs: ready && savageAllowed(band, (phone && mainApp) || cleanSongs),
  };
}

export const SAVAGE_PASS_KEY = ["savage-pass"] as const;

/** Whether a Savage Pass is running (savage-pass.ts). */
export function useSavagePass(enabled: boolean): boolean {
  const { user } = useAuth();
  const load = useServerFn(mySavagePass);
  const { data } = useQuery({
    queryKey: [...SAVAGE_PASS_KEY, user?.id],
    queryFn: () => load(),
    enabled: enabled && !!user && !user.is_anonymous,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  return !!data?.until && data.until > Date.now();
}
