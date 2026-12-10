// Confidence from results (the Boss, 2026-12-10: "Fix what u need to", after the win-rate check). The signals'
// confidence score didn't predict winners on the account: 14 days showed 75% trades winning 71% while 80-85% trades
// won 39-44% and lost the most, because a higher score picks a bigger lot (copy-feed.ts lotForBand). So each score
// band (5 points wide) is judged on its own closed trades and the lot follows its real win rate: 35% or less of
// trades won → the band's smallest lot, 65% or more → its biggest. Too few trades → the score as it is. Pure.
export const CAL_MIN = 20;
export const CAL_DAYS = 14;
const LOW_WIN = 0.35;
const HIGH_WIN = 0.65;

export type ConfResult = { confidence_pct: number | null; profit: number | null };

export const bandOf = (c: number) => Math.floor(c / 5) * 5;

/** The confidence to size the lot with: the score band's real win rate on lotForBand's 55-90 scale. */
export function calibratedConfidence(rows: ConfResult[], confidence: number | null | undefined): number | null {
  if (confidence == null) return null;
  const c = Number(confidence);
  if (!Number.isFinite(c)) return null;
  const mine = rows.filter(
    (r) => r.confidence_pct != null && bandOf(Number(r.confidence_pct)) === bandOf(c) && Number.isFinite(Number(r.profit)),
  );
  if (mine.length < CAL_MIN) return c;
  const win = mine.filter((r) => Number(r.profit) > 0).length / mine.length;
  const t = Math.min(1, Math.max(0, (win - LOW_WIN) / (HIGH_WIN - LOW_WIN)));
  return Math.round(55 + 35 * t);
}
