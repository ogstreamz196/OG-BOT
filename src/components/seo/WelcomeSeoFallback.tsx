import masterLogo from "@/assets/og-bot-master-logo-900.webp";
import { onMusicHost } from "@/lib/seo-host";
import { OG_MUSIC } from "@/sub-apps/registry";

/**
 * Server-rendered stand-in for /welcome while the real page loads.
 *
 * People see a calm branded loading screen (the OG BOT logo, gently glowing).
 * Below it, out of the first screen but not hidden, is the landing-page copy
 * that search engines and AI tools read, since the real page only renders in
 * the browser. The browser swaps all of this for the real page once it loads.
 */
export function WelcomeSeoFallback() {
  return (
    <main className="min-h-dvh bg-card text-foreground">
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6"
      >
        <img
          src={masterLogo}
          alt="OG B0T"
          width={900}
          height={714}
          fetchPriority="high"
          className="h-auto w-[min(15rem,62vw)] drop-shadow-[0_0_28px_var(--color-primary)] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_74%)] motion-safe:animate-pulse motion-safe:[animation-duration:2.6s]"
        />
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
          Loading…
        </p>
      </div>

      {onMusicHost() ? <MusicCopy /> : <MainCopy />}
    </main>
  );
}

/** Di55 TRACKZ's own front page, in the same words as MusicLanding. */
function MusicCopy() {
  const copy = OG_MUSIC.landingCopy;
  return (
    <div className="mx-auto max-w-3xl px-4 pb-10">
      <p className="text-xs font-black uppercase tracking-[0.18em] text-primary">
        0G B0T - Di55 TRACKZ
      </p>
      <h1 className="mt-3 font-display text-3xl sm:text-5xl">{copy.title}</h1>
      <p className="mt-3 text-muted-foreground">{copy.line}</p>
      {copy.points.map((p) => (
        <section key={p.title} className="mt-6">
          <h2 className="text-xl font-bold">{p.title}</h2>
          <p className="text-muted-foreground">{p.text}</p>
        </section>
      ))}
    </div>
  );
}

function MainCopy() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-10">
      <p className="text-xs font-black uppercase tracking-[0.18em] text-primary">
        OG Streamz · Powered by OG B0T
      </p>
      <h1 className="mt-3 font-display text-3xl sm:text-5xl">
        Cuss the bot. Drop the diss. Or cook a hit.
      </h1>
      <p className="mt-3 text-muted-foreground">
        Step into the world of OG B0T. Enter the battle, create your sound and unleash your
        creativity. Your ideas. Your rules. No limits.
      </p>

      <section className="mt-8">
        <h2 className="text-xl font-bold">Choose your mode</h2>
        <h3 className="mt-3 font-semibold">0G F0RUM</h3>
        <p className="text-muted-foreground">Cuss OG B0T. Bank O.G CA$H for every hit.</p>
        <h3 className="mt-3 font-semibold">Make a Track</h3>
        <p className="text-muted-foreground">Your idea. Real vocals. Cover art. Done.</p>
        <h3 className="mt-3 font-semibold">Sports Guide</h3>
        <p className="text-muted-foreground">Daily fixtures, fight cards and TV listings.</p>
        <h3 className="mt-3 font-semibold">OG Carrom</h3>
        <p className="text-muted-foreground">
          Strike. Pocket. Win. Online, vs the computer or with mates.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold">Unleash your OG powers</h2>
        <h3 className="mt-3 font-semibold">Cuss &amp; Destroy</h3>
        <p className="text-muted-foreground">
          Enter the 0G F0RUM. Unleash savage disses, brutal comebacks and personalised diss tracks.
        </p>
        <h3 className="mt-3 font-semibold">OG Hit Factory</h3>
        <p className="text-muted-foreground">
          Turn your ideas into personalised tracks with real vocals, custom cover art and unlimited
          creativity.
        </p>
        <h3 className="mt-3 font-semibold">Earn OG Rewards</h3>
        <p className="text-muted-foreground">
          Collect O.G CA$H, claim daily rewards and earn lifetime referral commissions.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold">Your next prompt could be a hit.</h2>
        <p className="text-muted-foreground">
          Free account in seconds. 15 days of PRO on us, no card needed.
        </p>
      </section>

      <nav className="mt-8 flex flex-wrap gap-4 text-sm underline">
        <a href="/terms">Terms of Use</a>
        <a href="/policy">Privacy Policy</a>
        <a href="/trust">Trust &amp; Privacy</a>
        <a href="/styles/rap">AI rap generator</a>
      </nav>
    </div>
  );
}
