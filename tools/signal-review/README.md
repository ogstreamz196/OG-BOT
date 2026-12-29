# Intel signal review

This tool reads the engine's local MT5 replica in a read-only SQLite transaction. It has no order, broker, credentials, messaging or deployment integration. Run with Node 22.13+ from the checkout, passing the configured Data directory and an explicit cutoff chosen before inspecting later trades.

```powershell
node tools/signal-review/replay.check.mjs
node tools/signal-review/intel.mjs 'C:\OG-SIGNAL-ENGINE\Data' '2026-12-20T00:00:00Z'
```

Verify the last close and replica completeness against the journal. Use one account and currency. A stale or incomplete copy cannot establish current performance. The CLI prints aggregate results only. For a deduplicated JSON array use `node tools/signal-review/replay.mjs trades.json 2026-12-20T00:00:00Z` with strategy, market, direction, opened_at, closed_at and profit, optionally id and status. Keep raw exports outside Git. Use realised broker results including fees once. No extra spread subtraction.

The candidate groups by strategy, market and side. From the latest 20 closes before the cutoff, require eight examples and a net loss with either profit factor below 0.9 or win rate below 40%. Freeze these exclusions through evaluation. Compare against actually observed fills. Ignore invalid chronology and positions spanning the cutoff. Drawdown starts from zero and uses closed results, losses first on timestamp ties. Open risk, changed future fills, correlated grids, slippage on hypothetical orders and position sizing are not simulated. A positive result still needs independent forward testing.

The first historical test rejected the filter. Despite a higher win percentage, profit factor and average result fell. Do not tune it on that same period and call the result independent. Record the next trial's cutoff, market coverage and rule before the next observation window. Compare separate dates and count independent setups. Keep actual group alerts, practice setups and MT5 orders separate, especially HFT and flood.

## Paper watchlist

```powershell
node tools/signal-review/practice.mjs 'C:\OG-SIGNAL-ENGINE\Data' '2026-12-20T00:00:00Z' '2026-12-25T00:00:00Z'
```

This reads Database/signals.db with SQLite query-only turned on. It ranks market, side and chart combinations from practice observations in the preceding 30 days. The first observation per half-hour counts even if later copies had a better outcome. A setup must have closed before the cutoff to enter training. Outcomes use recorded signed pips times pip size divided by initial stop distance. One R equals that initial price risk. The extra 0.05R per observation is an assumed execution stress, separate from the spread model and not a measurement of fees.

A group needs 30 independent time buckets across five UTC days, average above 0.10R, and both chronological 70% and 30% portions above 0.05R. These are trial assumptions. The watchlist freezes before evaluating the next interval. Results compare all settled observations with qualifying ones, excluding positions spanning boundaries. Open and unfilled setups do not count as wins. Correlated markets and overlapping positions can still overstate sample size. The reported drawdown sums equal-risk closed outcomes, not an account equity curve. Empty watchlists mean no qualifying evidence. They should never trigger a fallback order.

### Historical check on 25 December

The replicated practice window started on 9 December. At the 20 December UTC split, 2,453 training observations covered 152 groups. Just 21 groups met the count threshold and none qualified overall. The next five days had 994 settled first observations across 32 markets, 142 positive. The observed mean was −0.716R before additional stress. No selected trades means there is no candidate return. Inspect price units, spread measurement, the handling of candles that hit both levels, and settlement delays before treating these practice records as representative of fills. The engine's existing same-candle stop-first rule is conservative. Verify it against ticks where available, without silently substituting a more favourable convention.
