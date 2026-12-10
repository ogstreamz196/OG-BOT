// Loads each score band's shadow results for signal-score.ts: two counts per band over 14 days (created_at is
// indexed), shared for 30 minutes. Nothing is deleted or written. Fails quiet: no stats, raw scores.
import { SCORE_MIN_N, type BandStats } from "./signal-score";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;
const BANDS = [50, 55, 60, 65, 70, 75, 80, 85, 90];

export async function scoreBands(admin: Admin): Promise<BandStats> {
  const { cached } = await import("./server-cache");
  return cached("signal-score-bands", 30 * 60_000, async () => {
    const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const count = async (band: number, outcomes: string[]) => {
      const { count: c } = await admin
        .from("signal_shadows")
        .select("key", { count: "exact", head: true })
        .gte("created_at", since)
        .gte("confidence_pct", band)
        .lt("confidence_pct", band + 5)
        .in("outcome", outcomes);
      return Number(c ?? 0);
    };
    const out: BandStats = {};
    for (const b of BANDS) {
      const n = await count(b, ["win", "loss", "flat"]);
      if (n >= SCORE_MIN_N) out[b] = { n, wins: await count(b, ["win"]) };
    }
    return out;
  }).catch(() => ({}) as BandStats);
}
