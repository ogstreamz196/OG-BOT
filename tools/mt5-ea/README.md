# OG_BTC_Scalper.mq5 (not in use)

A stand-alone MetaTrader 5 expert advisor for BTCUSD on M1/M5. The Boss asked for it on 2026-12-11, "if it
improves my trading bot". It is not part of the OG B0T setup: the signals bot, the copier (magic 196196) and the
PC engine don't use it. It has its own magic number (196197), and it limits how many positions all bots together
hold on BTCUSD.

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

Five other variations all lost. This matches the OG B0T trade record (bitcoin lost on the 1- and 5-minute charts
and made money on the 1-hour chart) and the HFT lab (no bitcoin hold up to 5 minutes beats the spread). Don't run
it on a live account unless the MT5 Strategy Tester ("Every tick based on real ticks", Vantage's own BTCUSD) and a
demo show something different.
