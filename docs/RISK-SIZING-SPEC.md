# Risk sizing and dollar targets for the MT5 bot (draft for the Boss to confirm)

Status: partly built (2026-11-30). The sizing, live balance, risk budget and broker stop and TP1 are in place (src/lib/risk-sizing.ts, placeAutoTrade). Not built yet: the trailing stop at $4, the runner stop at halfway, the quick scalp, the Telegram lot card removal, and the risk toggle on the Signals controls. Read this with
CLAUDE.md (the broker stop rule changed that day) and AGENTS.md (MT5 auto-trading).

## Units

All money targets are dollars of profit or loss in the account, after the spread. They are not price
moves. Price moves are converted with the broker's contract size, read from Vantage's own numbers and
not hard-coded:

- Gold (XAUUSD): 100 oz per lot. $1 of price move is $100 per lot, so $1 per 0.01 lot.
- Bitcoin (BTCUSD): 1 coin per lot (CONTRACT_SIZE in broker-quotes.server.ts). $1 of price move is $1 per lot.

The spread is the broker's live spread, not a guess. broker-quotes.server.ts already records each
market's spread every minute in site_content "signals.spreads". Gold and bitcoin use their own spreads,
and the spread can change through the day, so every calculation uses the spread at the time of the order.

## Account risk

The Boss sets one total risk for the whole account: 10%, 25% or 50% of the balance. The toggle lives in
the Signals controls, replacing the lot-size settings in the Telegram copy card. The risk is the total
of all open trades, not per trade.

- Budget = balance × risk %.
- Risk of one trade = stop distance in dollars per lot × lot, plus the round-turn spread cost per lot.
- A new trade is sized to fit the budget that is still unused. If the unused budget is below the
  smallest lot's risk (0.01), the trade is skipped.
- Lot is rounded down to 0.01 and capped at 0.02 for normal trades. Quick scalps are 0.02.
- Stop distance is never less than two spreads, so a trade can't be stopped out by the spread alone.

## Dollar targets (in account dollars, after the spread)

- Quick scalp (rebate mode): close when the trade shows $2 profit after the spread.
- Trail: once a trade shows $4 profit in MT5, the trailing stop starts.
- TP1: $10 profit. Close half there.
- Runner: its stop moves to halfway between entry and TP1 (about $5 profit), then it trails. It closes
  at market when its own levels are reached.
- Aim higher when risk is higher: TP1 scales with the risk setting (open question below).

## The broker stop and take profit

Every order goes to Vantage with the bot's stop loss and the first take profit (TP1 converted to a
price). If the bot disconnects, the trade still has both. The bot keeps managing the trail, the half
close and the runner, and closes at market when its levels are reached.

## Decisions (the Boss, 2026-11-30)

- TP1 grows by 50% for each step of risk: $10 at 10%, $15 at 25%, $22.50 at 50%.
- Quick scalps (0.02 lot) sit outside the risk budget.
- The balance is read live from the broker at each order, and lot size is worked out from it at that moment.
- The broker stop loss and first take profit are sent with every order (CLAUDE.md, changed 2026-11-30).

## Open questions (answered above, kept for the record)

1. Does TP1 scale with the risk setting? For example $10 at 10%, $25 at 25%, $50 at 50%. Or is $10
   fixed and only the lot changes?
2. Quick scalps at 0.02: are they outside the risk budget or inside it?
3. Current balance, so the gold rule (over $300) and the 10/25/50% amounts can be checked.
