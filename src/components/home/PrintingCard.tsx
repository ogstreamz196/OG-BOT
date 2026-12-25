import { ModeCard } from "@/components/welcome/ModeCard";
import { modeArt } from "@/assets/mode-art";

// PRINTME3D (the Boss, 2026-12-22: "add it as a module inside ogbot.co.uk on home page next to the others").
// A photo becomes a 3D model, then a real print. Its own site on the OGSTREAMZ hub (repo PRINTME3D), opened in a
// new tab: printme3d.co.uk, its business name and brand since 2026-12-25 (the Boss). Prints are physical goods, so it's fine in the phone apps too (src/lib/native-policy.ts).
export function PrintingCard({ compact, delay }: { compact?: boolean; delay: number }) {
  return (
    <ModeCard
      compact={compact}
      tone="blue"
      className="og-rise"
      style={{ animationDelay: `${delay}s` }}
      image={modeArt.printing3d}
      imageAlt="3D Printing badge: OG B0T holding a 3D-printed dog beside a 3D printer"
      eyebrow="New"
      {...(compact ? { badge: "New" } : {})}
      title="PRINTME3D"
      description="Turn a photo of your pet, car or family into a 3D model."
      cta="Make a 3D model"
      onClick={() => window.open("https://printme3d.co.uk", "_blank", "noopener,noreferrer")}
    />
  );
}
