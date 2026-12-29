// Whose PRO is about to stop, and what to say (the Boss, 2026-12-29: "prompt me on ogbot telegram when i should
// renew for them when the days come leading up to it. also remind them too"). Pure, tested; pro-ending.server.ts sends.
const DAY = 86_400_000;
export const REMIND_DAYS = 30;

export type VipRole = { user_id: string; expires_at: string | null };
export type EndingSub = {
  user_id: string;
  status: string;
  cancel_at_period_end: boolean | null;
  current_period_end: string | null;
};
export type Ending = { userId: string; endsAt: string };

const LIVE = new Set(["active", "trialing", "past_due"]);

/**
 * One entry per PRO member whose PRO stops within 30 days. A date on the PRO role decides when there is one (that's when
 * it's taken away); otherwise it's the end of a Stripe plan that won't renew. A plan that renews is never listed.
 */
export function proEnding(roles: VipRole[], subs: EndingSub[], now: number): Ending[] {
  const out = new Map<string, Ending>();
  for (const r of roles) {
    let endsAt = r.expires_at;
    if (!endsAt) {
      const live = subs.filter((s) => s.user_id === r.user_id && LIVE.has(s.status));
      if (!live.length || live.some((s) => !s.cancel_at_period_end || !s.current_period_end))
        continue;
      endsAt = live.map((s) => s.current_period_end!).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    }
    const left = Date.parse(endsAt) - now;
    if (left > 0 && left <= REMIND_DAYS * DAY) out.set(r.user_id, { userId: r.user_id, endsAt });
  }
  return [...out.values()];
}

/** Weekly from a month out, then the last day. Each kind is sent once per end date. */
export function reminderStep(endsAt: string, now: number) {
  const days = Math.ceil((Date.parse(endsAt) - now) / DAY);
  return {
    kind: days <= 1 ? "1d" : `w${Math.min(4, Math.ceil(days / 7))}`,
    when: days <= 1 ? "within a day" : `in ${days} days`,
  };
}

export const memberText = (when: string) =>
  `👑 <b>Heads up, PRO member</b>\n\nYour OG B0T PRO ends ${when}. Renew now to keep every style, perk and priority cooking.\n\n<a href="https://www.ogbot.co.uk/store">Renew PRO</a>`;

/** The Boss's prompt. `name` must already be safe for Telegram HTML. */
export function bossText(p: { name: string; when: string; endsAt: string; linked: boolean }) {
  const date = new Date(p.endsAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  });
  return (
    `👑 <b>PRO ending: ${p.name}</b>\n\nTheir PRO ends ${p.when} (${date}) and won't renew by itself. ` +
    `Open their page to give them more time.\n\n` +
    (p.linked
      ? "They get a reminder on Telegram too."
      : "They haven't linked Telegram, so they get no reminder. You'll need to tell them.")
  );
}
