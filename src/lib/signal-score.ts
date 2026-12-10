// The signals bot's own score learns (the Boss, 2026-12-10: "Use the signal bot's own score to learn"). The raw
// score didn't predict winners (the account: 75% trades won 71%, 80-85% won 39-44%). The shadow trades (every
// setup the scan builds, posted or not) give thousands of results per 5-point score band, so each band gets its
// real win rate against the average: a band that wins more than average is lifted, one that wins less is lowered,
// score' = 50 + (score - 50) × (band's win rate / everyone's), kept to 51-90. That learned score is what the alert
// bar is compared with. Stored scores stay raw, so the learning never feeds on its own output. Pure.
export const SCORE_MIN_N = 40;
export type BandStats = Record<number, { wins: number; n: number }>;

export const scoreBand = (c: number) => Math.floor(c / 5) * 5;

export function learnedScore(score: number, bands: BandStats): number {
  if (!Number.isFinite(score)) return score;
  const all = Object.values(bands).reduce((a, b) => ({ wins: a.wins + b.wins, n: a.n + b.n }), { wins: 0, n: 0 });
  const mine = bands[scoreBand(score)];
  if (!mine || mine.n < SCORE_MIN_N || !(all.n > 0) || !(all.wins > 0)) return score;
  const lift = mine.wins / mine.n / (all.wins / all.n);
  return Math.round(Math.min(90, Math.max(51, 50 + (score - 50) * lift)));
}
