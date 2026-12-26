// Offline only. One complete, deduplicated export from one account and currency.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function time(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)$/i.test(value)
  )
    return NaN;
  return Date.parse(value.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
}
const money = (cents) => cents / 100;
export function metrics(rows) {
  let wins = 0,
    gains = 0,
    losses = 0,
    peak = 0,
    drawdown = 0;
  for (const { p } of [...rows].sort((a, b) => a.close - b.close || a.p - b.p)) {
    if (p > 0) {
      wins++;
      gains += p;
    } else losses -= p;
    peak = Math.max(peak, gains - losses);
    drawdown = Math.max(drawdown, peak - (gains - losses));
  }
  const count = rows.length;
  return {
    count,
    wins,
    winPct: count ? Math.round((1000 * wins) / count) / 10 : null,
    pnl: money(gains - losses),
    perTrade: count ? money(Math.round((gains - losses) / count)) : null,
    profitFactor: losses ? Math.round((100 * gains) / losses) / 100 : null,
    closedDrawdown: money(drawdown),
  };
}
export function replay(input, cutoff) {
  const split = time(cutoff);
  if (!Number.isFinite(split) || !Array.isArray(input))
    throw new Error("Expected JSON array and UTC split");
  const groups = new Map(),
    train = [],
    test = [];
  let invalid = 0,
    crossing = 0;
  const seen = new Set();
  for (const r of input) {
    if (r?.id != null) {
      if (seen.has(r.id)) throw new Error("Duplicate trade id");
      seen.add(r.id);
    }
    const open = time(r?.opened_at),
      close = time(r?.closed_at);
    if (
      !Number.isFinite(open) ||
      !Number.isFinite(close) ||
      open > close ||
      typeof r.strategy !== "string" ||
      !r.strategy.trim() ||
      typeof r.market !== "string" ||
      !r.market.trim() ||
      !["BUY", "SELL"].includes(r.direction) ||
      (r.status !== undefined && r.status !== "closed") ||
      !["number", "string"].includes(typeof r.profit) ||
      !/^-?\d+(\.\d{1,2})?$/.test(String(r.profit)) ||
      !Number.isSafeInteger(Math.round(Number(r.profit) * 100))
    ) {
      invalid++;
      continue;
    }
    const key = JSON.stringify([r.strategy, r.market, r.direction]);
    const row = { key, open, close, strategy: r.strategy, p: Math.round(Number(r.profit) * 100) };
    if (close < split) {
      train.push(row);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    } else if (open >= split) test.push(row);
    else crossing++;
  }
  // Freeze the existing 8/20 and 0.9 rules per strategy × market × side before evaluation.
  const excluded = new Set();
  for (const [key, history] of groups) {
    const last = history
      .sort((a, b) => b.close - a.close || b.open - a.open || a.p - b.p)
      .slice(0, 20);
    if (last.length < 8) continue;
    const gains = last.reduce((sum, r) => sum + Math.max(0, r.p), 0);
    const losses = last.reduce((sum, r) => sum + Math.max(0, -r.p), 0);
    if (
      gains < losses &&
      (10 * gains < 9 * losses || last.filter((r) => r.p > 0).length < 0.4 * last.length)
    )
      excluded.add(key);
  }
  const kept = test.filter((r) => !excluded.has(r.key));
  const blocked = test.filter((r) => excluded.has(r.key));
  const strategies = [...new Set([...train, ...test].map((r) => r.strategy))]
    .sort()
    .map((strategy) => ({
      strategy,
      prior: metrics(train.filter((r) => r.strategy === strategy)),
      heldOut: metrics(test.filter((r) => r.strategy === strategy)),
    }));
  const snapshot = metrics(test),
    trial = metrics(kept);
  const reject = [];
  if (!blocked.length) reject.push("no difference");
  if (!trial.count || trial.pnl <= 0) reject.push("non-positive result");
  if (!trial.count || trial.perTrade <= snapshot.perTrade) reject.push("no expectancy gain");
  if (trial.closedDrawdown > snapshot.closedDrawdown) reject.push("higher closed drawdown");
  return {
    assessment: reject.length ? "reject" : "paper review only",
    reject,
    strategies,
    invalid,
    crossing,
    training: metrics(train),
    baseline: snapshot,
    candidate: trial,
    blocked: metrics(blocked),
    groups: [...excluded].map((key) => ({
      group: JSON.parse(key),
      prior: metrics(groups.get(key).slice(0, 20)),
      heldOut: metrics(blocked.filter((r) => r.key === key)),
    })),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , file, split] = process.argv;
  console.log(JSON.stringify(replay(JSON.parse(readFileSync(file, "utf8")), split), null, 2));
}
