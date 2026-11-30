import { ModeCard } from "@/components/welcome/ModeCard";
import { modeArt } from "@/assets/mode-art";
import { useIsNativeApp } from "@/hooks/use-signals-portal";

// The Boss's sister apps for families (2026-11-30), shown next to OG Carrom on the home page and the welcome page.
// - CoDUB: children invent games, real developers build them. Website only: CoDUB plans are paid by card (Stripe),
//   and paying for digital things outside the store's billing stays out of the phone apps (src/lib/native-policy.ts).
// - Squishy City: a free 3D town for children, no ads. Fine everywhere.
// Both open in a new tab on their own sites.
const open = (url: string) => {
  if (typeof window !== "undefined") window.open(url, "_blank", "noopener,noreferrer");
};

export function FamilyAppCards({ compact, delay }: { compact?: boolean; delay: number }) {
  const native = useIsNativeApp();
  return (
    <>
      {native === false && (
        <ModeCard
          compact={compact}
          tone="gold"
          className="og-rise"
          style={{ animationDelay: `${delay}s` }}
          image={modeArt.codub}
          imageAlt="CoDUB badge: the CoDUB robot by a glowing portal"
          eyebrow="For families"
          {...(compact ? { badge: "New" } : {})}
          title="CoDUB"
          description="Kids invent the game. Real developers build it. Parents stay in control."
          cta="Visit CoDUB"
          onClick={() => open("https://codub.download")}
        />
      )}
      <ModeCard
        compact={compact}
        tone="emerald"
        className="og-rise"
        style={{ animationDelay: `${delay + 0.1}s` }}
        image={modeArt.squishyCity}
        imageAlt="Squishy City badge: three smiling Squishys in front of a colourful city"
        eyebrow="Free for kids"
        {...(compact ? { badge: "No ads" } : {})}
        title="Squishy City"
        description="A bright 3D town for kids. Explore, build and play. No ads."
        cta="Play Squishy City"
        onClick={() => open("https://squishy.city")}
      />
    </>
  );
}
