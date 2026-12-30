import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  component: TermsPage,
  head: () => ({
    meta: [
      { title: "Terms of Use | OG B0T — AI Songs & Diss Tracks" },
      {
        name: "description",
        content:
          "Terms of Use for the OG B0T app and ogbot.co.uk — subscriptions, O.G CA$H, generated content, acceptable use and cancellation.",
      },
      { property: "og:title", content: "Terms of Use | OG B0T — AI Songs & Diss Tracks" },
      {
        property: "og:description",
        content:
          "The rules for using OG B0T: subscriptions, O.G CA$H, generated tracks, acceptable use and cancellation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold text-foreground">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function TermsPage() {
  return (
    <main className="safe-top safe-bottom safe-x mx-auto max-w-3xl px-5 py-12 text-foreground">
      <Link
        to="/welcome"
        className="-ml-2 inline-flex min-h-11 items-center px-2 text-xs font-semibold uppercase tracking-[0.28em] text-muted-foreground hover:text-foreground"
      >
        ← Back
      </Link>
      <h1 className="font-display mt-3 text-3xl font-black sm:text-4xl">Terms of Use</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        OG B0T is operated by OG Studio. Last updated: 30 September 2026. By using the OG B0T app or{" "}
        <a href="https://ogbot.co.uk" className="text-primary underline">
          ogbot.co.uk
        </a>{" "}
        you agree to these terms.
      </p>

      <div className="mt-10 space-y-8">
        <Section title="1. Your account">
          <p>
            You must be 13 or older to hold an account, and give your real date of birth when we
            ask. Under 18s get a version without swearing; the full version is for people aged 18
            and over, on the website only. Keep your sign-in details secure; you are responsible for
            activity on your account. We may suspend accounts used for abuse, fraud, or to farm free
            credits.
          </p>
        </Section>

        <Section title="2. O.G CA$H">
          <p>
            O.G CA$H is a limited, non-transferable licence to use features inside OG B0T and the
            other OGSTREAMZ apps. It has no cash value and cannot be exchanged for money. Unused O.G
            CA$H is forfeited if you delete your account.
          </p>
          <p>
            <strong className="text-foreground">Refunds:</strong> once any O.G CA$H from a purchase
            have been used, that purchase cannot be refunded. Website purchases can only be refunded
            within 14 days and only while all of the purchased O.G CA$H are unused. Purchases made
            in the Apple App Store or Google Play are refunded by Apple or Google under their own
            rules and time limits. Contact{" "}
            <a href="mailto:ogbot196@gmail.com" className="text-primary underline">
              ogbot196@gmail.com
            </a>{" "}
            with any question.
          </p>
        </Section>

        <Section title="3. Subscriptions and billing">
          <p>
            OG B0T PRO is an auto-renewing subscription. Payment is charged to your Apple ID or
            Google Play account at confirmation of purchase. It renews automatically at the same
            price unless cancelled at least 24 hours before the end of the current period, and your
            account is charged for renewal within 24 hours of the period ending.
          </p>
          <p>
            Manage or cancel your subscription in your Apple ID settings or your Google Play account
            settings after purchase. Purchases made on the website are handled by Stripe and can be
            managed from the Store page.
          </p>
        </Section>

        <Section title="4. Content you create">
          <p>
            You keep ownership of the prompts you write. Subject to these terms and your plan, you
            may use the tracks, lyrics and cover art you generate for personal and commercial
            purposes. You are responsible for making sure your prompts and generated content do not
            infringe anyone's rights.
          </p>
        </Section>

        <Section title="5. Acceptable use">
          <p>
            Do not use OG B0T to create or share content that is unlawful, harassing, hateful,
            sexually explicit involving minors, or that impersonates a real person in a harmful or
            deceptive way. Explicit-language modes are for adult users and are still subject to
            these rules.
          </p>
          <p>
            We have zero tolerance for objectionable content or abusive users. Tracks, lyrics,
            Community and 0G F0RUM posts are moderated. Every track has a Report button: a reported
            track is hidden straight away while we review it, and we act on every report within 24
            hours, removing content that breaks these rules and closing the account responsible. You
            can also block a creator so their tracks no longer play for you.
          </p>
          <p>
            Diss tracks are for fun. Don't use them to bully, threaten or harass a real person, or
            to target anyone for their race, religion, gender, sexuality, disability or nationality.
          </p>
        </Section>

        <Section title="Battle Zone rules">
          <p>
            Battle Zone is for adults aged 18 and over. You trade clean comebacks with OG B0T, who
            is an AI, and you must agree to these rules before you can post. Objectionable content
            means anything on this list, and none of it is allowed:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>swearing, slurs or sexual content</li>
            <li>
              insults or claims about race, religion, nationality, disability, health, age, gender,
              sexuality or looks
            </li>
            <li>bullying or aiming at another player, or at anyone who isn't OG B0T</li>
            <li>threats, encouraging self-harm, or anything illegal</li>
            <li>phone numbers, addresses, links or anyone's private details</li>
            <li>spam, or trying to get round the checks</li>
          </ul>
          <p>
            Every message, OG B0T's included, is checked before it shows. He only cusses you back if
            you switch that on, and you can switch it off at any time. You can report any message or
            player, and block any player, from the message itself. We act on every report within 24
            hours: we remove what breaks the rules and suspend or permanently ban the player behind
            it. Tracks made in Battle Zone are about you, by your own choice, and only you can hear
            them.
          </p>
        </Section>

        <Section title="6. Generated content disclaimer">
          <p>
            Songs, lyrics and replies are produced by automated systems and may be inaccurate or
            unexpected. They are provided "as is" without warranty, and OG B0T is not liable for how
            generated content is used.
          </p>
        </Section>

        <Section title="7. Ending your account">
          <p>
            You can delete your account at any time in Settings, or see{" "}
            <Link to="/delete-account" className="text-primary underline">
              how to delete your account
            </Link>
            . We may end or suspend access if these terms are broken.
          </p>
        </Section>

        <Section title="8. Privacy, changes and contact">
          <p>
            Our{" "}
            <Link to="/policy" className="text-primary underline">
              Privacy Policy
            </Link>{" "}
            explains how we handle your data. We may update these terms; material changes will be
            shown in the app or on this page with a new date. Questions?{" "}
            <a href="mailto:ogbot196@gmail.com" className="text-primary underline">
              ogbot196@gmail.com
            </a>
            .
          </p>
        </Section>
      </div>
    </main>
  );
}
