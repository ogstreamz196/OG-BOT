// Trades per day on the Boss's account, with flood mode on and off (the entries database, mt5_trades.flood).
// Pure: the caller reads the rows. Trades from before the flood flag existed count as not flooded.

export type FrequencyRow = { flood?: boolean | null; created_at: string };

export function frequencyByFlood(
  rows: FrequencyRow[],
  now: number,
  days = 7,
): { flood: { count: number; perDay: number }; normal: { count: number; perDay: number } } {
  const from = now - days * 86_400_000;
  let flood = 0;
  let normal = 0;
  for (const r of rows) {
    const t = Date.parse(r.created_at);
    if (!Number.isFinite(t) || t < from || t > now) continue;
    if (r.flood === true) flood++;
    else normal++;
  }
  const perDay = (n: number) => Math.round((n / days) * 100) / 100;
  return {
    flood: { count: flood, perDay: perDay(flood) },
    normal: { count: normal, perDay: perDay(normal) },
  };
}
