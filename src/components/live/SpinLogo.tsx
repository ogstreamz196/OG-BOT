// A logo that turns in 3D, like a coin on a stand (the live stream page; the Boss, 2026-12-09: "Make the logos 3d
// and spin them"). CSS only: the graphics card turns it, so it costs almost nothing to stream. Off with ?lite=1
// and for people who ask their device for less motion.
import { cn } from "@/lib/utils";

export const SPIN_CSS = `
@keyframes og-spin3d { from { transform: rotateY(0deg); } to { transform: rotateY(360deg); } }
@keyframes og-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
.og-spin-stage { perspective: 700px; }
.og-spin { transform-style: preserve-3d; animation: og-spin3d var(--og-spin, 9s) linear infinite; position: relative; }
.og-spin > img { backface-visibility: hidden; display: block; }
.og-spin > img + img { position: absolute; inset: 0; transform: rotateY(180deg); }
.og-bob { animation: og-bob 4s ease-in-out infinite; }
.og-live-lite .og-spin, .og-live-lite .og-bob { animation: none; }
@media (prefers-reduced-motion: reduce) { .og-spin, .og-bob { animation: none; } }
`;

export function SpinLogo({
  src,
  alt,
  size,
  seconds = 9,
  className,
  glow = "rgba(250,204,21,0.45)",
}: {
  src: string;
  alt: string;
  size: number;
  seconds?: number;
  className?: string;
  glow?: string;
}) {
  return (
    <div className={cn("og-spin-stage og-bob shrink-0", className)} style={{ width: size, height: size }}>
      <div className="og-spin" style={{ width: size, height: size, ["--og-spin" as string]: `${seconds}s` }}>
        {/* The front and the back are the same picture, so it never shows a blank side. */}
        <img
          src={src}
          alt={alt}
          width={size}
          height={size}
          className="h-full w-full rounded-full object-contain"
          style={{ filter: `drop-shadow(0 0 14px ${glow})` }}
        />
        <img
          src={src}
          alt=""
          aria-hidden
          width={size}
          height={size}
          className="h-full w-full rounded-full object-contain"
          style={{ filter: `drop-shadow(0 0 14px ${glow})` }}
        />
      </div>
    </div>
  );
}
