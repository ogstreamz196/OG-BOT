# OG_BTC_Scalper.mq5 (its rules run as EA MODE)

A stand-alone MetaTrader 5 expert advisor for BTCUSD on M1/M5. The Boss asked for it on 2026-12-11, "if it
improves my trading bot". The .mq5 file itself is stand-alone (magic 196197; the copier uses 196196). Its rules also run inside OG B0T as
**EA MODE**, a switch on the Copy Trader B0T card (`src/lib/ea-mode.ts`, see AGENTS.md), which trades the Boss's account
through the normal order path with one position per signal (take profit 1.5R), beside every other strategy, with
no limits of its own: only the balance floor stops it and the $30 cap closes any trade.

Rules: it trades only in the 15-minute trend's direction, with two setups (a squeeze breakout and a pullback to
the EMA). Before entering it checks the spread is not spiking, that the ATR is at least 5 spreads and that the first
target is at least 3 spreads away. Each trade is split into a first target (1R) and a runner (2.5R), both with stop
loss and take profit at the broker. It moves the stop to breakeven at 0.7R, starts an ATR trail at 1.2R, cuts early
when the trend fails and closes on a time stop. It has a daily loss limit, a losing-streak pause and a daily trade
cap.

## What the replay showed (2026-12-11)

The same rules were replayed bar by bar on 3 months of real BTC 5-minute candles (Sep-Nov 2026), with Vantage's
~$17 spread on every trade. Inside a bar the stop was checked before the target.

| Version | Trades/day | Avg per trade | Profit factor | Total, 91 days |
| --- | --- | --- | --- | --- |
| Defaults, $17 spread | 9.7 | −0.17R | 0.67 | −149R |
| Defaults, no spread | 15.7 | −0.03R | 0.94 | −36R |
| Wider stop and targets, ATR ≥ 10 spreads | 1.8 | −0.01R | 0.97 | −2R |
| EA MODE now (spread counted, see below), $17 spread | 3.5 | −0.12R | 0.76 | −39R |

**Spread counted (2026-12-12, the Boss: "Do it so vantage spread is considered when ea mode").** EA MODE's
stop now sits 1.2 ATR from the price a trade closes on (a buy's bid, a sell's ask), 1R is the whole loss (stop plus
spread), the take profit is 2R of that, and it skips any setup where the spread is over a tenth of the stop. On the
same data (one position, take profit 1.5R before) that cut the loss from −163R to −39R and the trades from 10 to 3.5 a
day, but it still loses: without the spread the rules break about even, so no spread handling makes them pay.

Five other variations all lost. This matches the OG B0T trade record (bitcoin lost on the 1- and 5-minute charts
and made money on the 1-hour chart) and the HFT lab (no bitcoin hold up to 5 minutes beats the spread). Don't run
it on a live account unless the MT5 Strategy Tester ("Every tick based on real ticks", Vantage's own BTCUSD) and a
demo show something different.
