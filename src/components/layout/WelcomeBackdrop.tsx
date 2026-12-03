import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useIsNativeApp } from "@/hooks/use-signals-portal";
import signals from "@/assets/wallpaper/signals-280.webp";
import store from "@/assets/wallpaper/store-280.webp";
import vault from "@/assets/wallpaper/vault-280.webp";
import battle from "@/assets/wallpaper/battle-280.webp";
import track from "@/assets/wallpaper/track-280.webp";
import sports from "@/assets/wallpaper/sports-280.webp";
import carrom from "@/assets/wallpaper/carrom-280.webp";

/**
 * The app wallpaper (the Boss, 2026-12-01: "improve the app wallpapers and make it 3D, but don't let it
 * get in the way of the real text or app logos; add app-related images scattered in blank areas").
 *
 * Layers, all behind everything and under the smoky tint (body::after), so text always wins:
 * - the brand blobs, as before;
 * - a blue glow and slow embers for depth;
 * - on wide screens only, the app's own art as tilted 3D cards in the side margins (never the middle,
 *   where the text is), drifting a little with the pointer and the page scroll.
 *
 * Phones get no cards (there's no empty margin to put them in, and they aren't downloaded there).
 * The phone apps never show the Signals or Vault cards (store rules, native-policy.ts). Reduced
 * motion: everything stays still. Pure decoration: fixed, aria-hidden, no pointer events.
 */

export type WallpaperCard = {
  src: string;
  /** Which edge it sits on, and how far down the screen (0-100). */
  side: "left" | "right";
  top: number;
  /** Size in px at 1440 wide (scaled down on smaller screens). */
  size: number;
  /** Tilt in degrees, and how much it moves with the pointer (bigger = closer). */
  tilt: number;
  depth: number;
  /** Website only (store rules for the phone apps). */
  webOnly?: boolean;
};

export const WALLPAPER_CARDS: readonly WallpaperCard[] = [
  { src: battle, side: "left", top: 12, size: 150, tilt: 14, depth: 1.0 },
  { src: signals, side: "right", top: 10, size: 140, tilt: -14, depth: 0.8, webOnly: true },
  { src: track, side: "left", top: 44, size: 124, tilt: 10, depth: 0.6 },
  { src: store, side: "right", top: 40, size: 132, tilt: -10, depth: 1.0 },
  { src: sports, side: "left", top: 74, size: 112, tilt: 16, depth: 0.7 },
  { src: vault, side: "right", top: 70, size: 118, tilt: -16, depth: 0.6, webOnly: true },
  { src: carrom, side: "right", top: 92, size: 96, tilt: -8, depth: 0.5 },
];

/** The cards for this platform (the phone apps leave out the website-only ones). Pure. */
export function wallpaperCards(native: boolean): readonly WallpaperCard[] {
  return native ? WALLPAPER_CARDS.filter((c) => !c.webOnly) : WALLPAPER_CARDS;
}

/** Cards only where there's empty margin beside the content (and never for reduced motion's sake). */
const WIDE = "(min-width: 1280px)";

function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return wide;
}

/** `cards` swaps in another set of side art (a sub app shows only its own). */
export function WelcomeBackdrop({ cards }: { cards?: readonly WallpaperCard[] } = {}) {
  const wide = useWide();
  // The 3D layers go straight onto <body>: a page container with a transform (the welcome page's
  // <main> has one) would otherwise turn "fixed" into "scrolls with the page".
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const native = useIsNativeApp() === true;
  const layer = useRef<HTMLDivElement>(null);

  // Pointer and scroll parallax: one CSS variable pair, written at most once a frame.
  useEffect(() => {
    const el = layer.current;
    if (!el || !wide) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let px = 0;
    let py = 0;
    const paint = () => {
      frame = 0;
      const sy = Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 3));
      el.style.setProperty("--wp-x", px.toFixed(3));
      el.style.setProperty("--wp-y", (py + sy * 0.6).toFixed(3));
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const move = (e: PointerEvent) => {
      px = e.clientX / window.innerWidth - 0.5;
      py = e.clientY / window.innerHeight - 0.5;
      ask();
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", ask, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", ask);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [wide]);

  return (
    <div
      aria-hidden
      className="og-backdrop pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="wc-blob absolute -left-32 top-10 h-[420px] w-[420px] rounded-full bg-gradient-brand opacity-30 blur-3xl" />
      <div
        className="wc-blob absolute -right-24 top-40 h-[360px] w-[360px] rounded-full bg-gradient-brand-soft opacity-40 blur-3xl"
        style={{ animationDelay: "-5s" }}
      />
      <div
        className="wc-blob absolute left-1/3 bottom-0 h-[480px] w-[480px] rounded-full bg-gradient-brand opacity-25 blur-3xl"
        style={{ animationDelay: "-9s" }}
      />
      {mounted &&
        createPortal(
          <div
            aria-hidden
            className="og-backdrop og-wp pointer-events-none fixed inset-0 overflow-hidden"
          >
            {/* Depth: a blue glow from below and slow embers rising at the edges. */}
            <div className="og-wp-glow absolute inset-0" />
            <div className="og-wp-embers absolute inset-0" />
            {wide && (
              <div ref={layer} className="og-wp-cards absolute inset-0">
                {(cards ?? wallpaperCards(native)).map((c, i) => (
                  <div
                    key={i}
                    className="og-wp-card"
                    style={
                      {
                        top: `${c.top}%`,
                        [c.side]: "clamp(18px, 2.4vw, 52px)",
                        "--wp-size": c.size,
                        "--wp-tilt": `${c.tilt}deg`,
                        "--wp-depth": c.depth,
                        "--wp-delay": `${-i * 2.3}s`,
                      } as React.CSSProperties
                    }
                  >
                    <img src={c.src} alt="" loading="lazy" decoding="async" draggable={false} />
                  </div>
                ))}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
