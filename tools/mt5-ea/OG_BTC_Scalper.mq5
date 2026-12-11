//+------------------------------------------------------------------+
//|                                               OG_BTC_Scalper.mq5 |
//|              OG B0T - BTCUSD intraday scalper for MetaTrader 5   |
//+------------------------------------------------------------------+
//| Edge: bitcoin's volatility clusters. Quiet stretches (a tight     |
//| price channel) are followed by bursts, and on short horizons a    |
//| burst that runs with the higher-timeframe trend tends to carry    |
//| on further than one against it. The EA trades two setups in the   |
//| trend's direction only:                                           |
//|   B = squeeze breakout: a strong candle closing out of a tight    |
//|       channel, with momentum (RSI) not yet exhausted;             |
//|   P = pullback: price dips back to the entry-chart EMA and the    |
//|       next candle closes back through the previous candle.        |
//| Costs come first: no entry when the spread is spiking, when the   |
//| chart's ATR is too small next to the spread, or when the first    |
//| target is under a set number of spreads. Every order carries its  |
//| stop loss and take profit at the broker. Trades are split into a  |
//| quick first target and a runner, moved to breakeven early,        |
//| trailed on ATR, cut early when the trend fails and closed on a    |
//| time stop. Daily loss, losing-streak and trade-count limits stop  |
//| it for the day. Magic 196197 (the OG copier uses 196196).         |
//+------------------------------------------------------------------+
#property copyright   "OG B0T"
#property link        "https://ogbot.co.uk"
#property version     "1.00"
#property description "BTCUSD M1/M5 scalper: trend-aligned squeeze breakouts and pullbacks,"
#property description "spread-aware entries, split targets, breakeven, ATR trail, early cut and time stop."

#include <Trade\Trade.mqh>

//--- inputs
input group "General"
input ulong           InpMagic              = 196197;     // Magic number (the OG copier uses 196196)
input ENUM_TIMEFRAMES InpTF                 = PERIOD_M5;  // Entry timeframe (M1 or M5)
input ENUM_TIMEFRAMES InpTrendTF            = PERIOD_M15; // Trend timeframe
input bool            InpUseBreakout        = true;       // Setup B: squeeze breakout
input bool            InpUsePullback        = true;       // Setup P: trend pullback

input group "Risk and protection"
input double InpRiskPct            = 0.5;   // Risk per trade, % of equity (both legs together)
input double InpFixedLots          = 0.0;   // Fixed lots per trade (0 = size from risk %)
input double InpMaxLots            = 1.0;   // Largest lots per trade
input int    InpMaxEaPositions     = 4;     // Most open positions for this EA (a split trade is 2)
input int    InpMaxSymbolPositions = 12;    // Most open positions on this symbol, every bot together
input double InpDailyLossPct       = 3.0;   // Stop for the day at this EA loss, % of day-start balance
input double InpDailyTargetPct     = 0.0;   // No new trades after this EA profit, % (0 = off)
input int    InpMaxTradesPerDay    = 60;    // Most new trades per day
input int    InpMaxLossStreak      = 5;     // Losing closes in a row before a pause (0 = off)
input int    InpPauseMinutes       = 60;    // Pause after that losing streak, minutes
input int    InpCooldownBars       = 1;     // Bars to wait after any losing close

input group "Costs and spread"
input double InpMaxSpreadPrice     = 0.0;   // Hard spread cap in price, e.g. 30 = $30 (0 = off)
input double InpSpikeMult          = 1.8;   // Skip while spread > this x its running average
input double InpMinAtrSpreads      = 5.0;   // Entry-chart ATR must be at least this many spreads
input double InpMinTpSpreads       = 3.0;   // First target must be at least this many spreads away
input double InpDeviationSpreads   = 0.5;   // Allowed slippage, in spreads
input int    InpEntryWindowPct     = 25;    // Signal stays valid for this % of the bar

input group "Signals"
input int    InpAtrPeriod          = 14;    // ATR period (entry chart)
input int    InpEmaPeriod          = 21;    // EMA period (entry chart)
input int    InpTrendFast          = 21;    // Trend EMA fast (trend chart)
input int    InpTrendSlow          = 55;    // Trend EMA slow (trend chart)
input int    InpRsiPeriod          = 7;     // RSI period (entry chart)
input double InpRsiBuyMin          = 55.0;  // Breakout buy needs RSI at least
input double InpRsiSellMax         = 45.0;  // Breakout sell needs RSI at most
input double InpRsiExhaust         = 82.0;  // No buy above this RSI, no sell below 100 minus it
input int    InpChannelBars        = 12;    // Squeeze channel length, bars
input double InpSqueezeAtr         = 3.5;   // Channel width at most this x ATR counts as a squeeze
input double InpBreakBody          = 0.55;  // Breakout candle: body at least this share of its range
input double InpBreakRangeAtr      = 1.0;   // Breakout candle: range at least this x ATR
input double InpPullbackAtr        = 0.35;  // Pullback must reach the EMA within this x ATR

input group "Exits"
input double InpSlAtr              = 1.2;   // Stop loss distance, x ATR (this is 1R)
input double InpTp1R               = 1.0;   // First take profit, R
input double InpTp2R               = 2.5;   // Runner take profit, R
input bool   InpSplit              = true;  // Split each trade into first target + runner
input double InpBeTriggerR         = 0.7;   // Move the stop to breakeven at this R
input double InpBeLockR            = 0.1;   // Breakeven stop locks this much R
input double InpTrailStartR        = 1.2;   // Start the ATR trail at this R
input double InpTrailAtr           = 1.0;   // Trail distance, x ATR
input int    InpEarlyCutBars       = 3;     // Early cut: after this many bars...
input double InpEarlyCutR          = 0.5;   // ...at this R lost or worse, with the trend lost
input int    InpMaxBars            = 18;    // Time stop: bars in the trade... (0 = off)
input double InpTimeStopR          = 0.3;   // ...close unless at least this R in profit

input group "Hours (server time)"
input int    InpStartHour          = 0;     // First hour to open trades
input int    InpEndHour            = 24;    // Stop opening trades at this hour (equal = all day)
input int    InpRolloverSkipMin    = 15;    // No entries this many minutes either side of midnight

//--- state
CTrade   g_trade;
int      g_hAtr  = INVALID_HANDLE;
int      g_hEma  = INVALID_HANDLE;
int      g_hFast = INVALID_HANDLE;
int      g_hSlow = INVALID_HANDLE;
int      g_hRsi  = INVALID_HANDLE;
int      g_digits = 0;
double   g_point = 0.0;
double   g_tickSize = 0.0;
double   g_spreadAvg = 0.0;
datetime g_lastBar = 0;
datetime g_dayStart = 0;
double   g_dayStartBalance = 0.0;
int      g_tradesToday = 0;
bool     g_dayHalted = false;
int      g_lossStreak = 0;
datetime g_pauseUntil = 0;
datetime g_lastLossTime = 0;
datetime g_lastLimitCheck = 0;
int      g_sigDir = 0;
string   g_sigCode = "";
datetime g_sigBar = 0;

//+------------------------------------------------------------------+
int OnInit()
  {
   if((ENUM_ACCOUNT_MARGIN_MODE)AccountInfoInteger(ACCOUNT_MARGIN_MODE) != ACCOUNT_MARGIN_MODE_RETAIL_HEDGING)
     {
      Print("OG EA: this EA needs a hedging account (it runs beside other bots on the same symbol).");
      return(INIT_FAILED);
     }
   if(InpRiskPct <= 0.0 && InpFixedLots <= 0.0)
     {
      Print("OG EA: set a risk % or fixed lots.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(InpSlAtr <= 0.0 || InpTp1R <= 0.0 || (InpSplit && InpTp2R <= InpTp1R))
     {
      Print("OG EA: the stop must be above 0 and the runner target beyond the first target.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(InpChannelBars < 3 || InpAtrPeriod < 2 || InpEmaPeriod < 2 || InpTrendFast >= InpTrendSlow)
     {
      Print("OG EA: check the channel, ATR, EMA and trend EMA periods.");
      return(INIT_PARAMETERS_INCORRECT);
     }
   if(PeriodSeconds(InpTrendTF) <= PeriodSeconds(InpTF))
      Print("OG EA: the trend timeframe should be above the entry timeframe.");
   if(StringFind(_Symbol, "BTC") < 0)
      PrintFormat("OG EA: built for BTCUSD, attached to %s.", _Symbol);

   g_digits   = (int)SymbolInfoInteger(_Symbol, SYMBOL_DIGITS);
   g_point    = SymbolInfoDouble(_Symbol, SYMBOL_POINT);
   g_tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(g_tickSize <= 0.0)
      g_tickSize = g_point;

   g_hAtr  = iATR(_Symbol, InpTF, InpAtrPeriod);
   g_hEma  = iMA(_Symbol, InpTF, InpEmaPeriod, 0, MODE_EMA, PRICE_CLOSE);
   g_hFast = iMA(_Symbol, InpTrendTF, InpTrendFast, 0, MODE_EMA, PRICE_CLOSE);
   g_hSlow = iMA(_Symbol, InpTrendTF, InpTrendSlow, 0, MODE_EMA, PRICE_CLOSE);
   g_hRsi  = iRSI(_Symbol, InpTF, InpRsiPeriod, PRICE_CLOSE);
   if(g_hAtr == INVALID_HANDLE || g_hEma == INVALID_HANDLE || g_hFast == INVALID_HANDLE ||
      g_hSlow == INVALID_HANDLE || g_hRsi == INVALID_HANDLE)
     {
      Print("OG EA: an indicator could not be created.");
      return(INIT_FAILED);
     }

   g_trade.SetExpertMagicNumber(InpMagic);
   g_trade.SetMarginMode();
   if(!g_trade.SetTypeFillingBySymbol(_Symbol))
      Print("OG EA: could not read the symbol's filling mode, using the default.");
   g_trade.LogLevel(LOG_LEVEL_ERRORS);

   CheckDay(TimeCurrent());
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   if(g_hAtr != INVALID_HANDLE)
      IndicatorRelease(g_hAtr);
   if(g_hEma != INVALID_HANDLE)
      IndicatorRelease(g_hEma);
   if(g_hFast != INVALID_HANDLE)
      IndicatorRelease(g_hFast);
   if(g_hSlow != INVALID_HANDLE)
      IndicatorRelease(g_hSlow);
   if(g_hRsi != INVALID_HANDLE)
      IndicatorRelease(g_hRsi);
  }

//+------------------------------------------------------------------+
void OnTick()
  {
   MqlTick tick;
   if(!SymbolInfoTick(_Symbol, tick))
      return;
   if(tick.ask <= 0.0 || tick.bid <= 0.0 || tick.ask < tick.bid)
      return;

   double spread = tick.ask - tick.bid;
   if(g_spreadAvg <= 0.0)
      g_spreadAvg = spread;
   else
      g_spreadAvg += (spread - g_spreadAvg) * 0.01;

   CheckDay(tick.time);

   bool newBar = false;
   datetime bar = iTime(_Symbol, InpTF, 0);
   if(bar != 0 && bar != g_lastBar)
     {
      newBar = (g_lastBar != 0);
      g_lastBar = bar;
     }

   double atr = 0.0;
   if(!ReadAtr(atr))
      return;

   ManagePositions(tick, atr, newBar);

   if(newBar || tick.time >= g_lastLimitCheck + 10)
     {
      g_lastLimitCheck = tick.time;
      CheckDailyLimits();
     }

   if(newBar)
     {
      g_sigDir = 0;
      g_sigCode = "";
      FindSignal(atr);
      if(g_sigDir != 0)
         g_sigBar = bar;
     }

   if(g_sigDir != 0)
     {
      int window = PeriodSeconds(InpTF) * InpEntryWindowPct / 100;
      if(g_sigBar != bar || tick.time > g_sigBar + window)
        {
         g_sigDir = 0;
         return;
        }
      if(CanOpen(tick, spread, atr))
        {
         OpenTrade(g_sigDir, g_sigCode, tick, spread, atr);
         g_sigDir = 0;
        }
     }
  }

//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
  {
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD || trans.deal == 0)
      return;
   if(!HistoryDealSelect(trans.deal))
      return;
   if((ulong)HistoryDealGetInteger(trans.deal, DEAL_MAGIC) != InpMagic)
      return;
   if(HistoryDealGetString(trans.deal, DEAL_SYMBOL) != _Symbol)
      return;
   ENUM_DEAL_ENTRY entry = (ENUM_DEAL_ENTRY)HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
   if(entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_OUT_BY)
      return;

   double net = HistoryDealGetDouble(trans.deal, DEAL_PROFIT) +
                HistoryDealGetDouble(trans.deal, DEAL_SWAP) +
                HistoryDealGetDouble(trans.deal, DEAL_COMMISSION);
   if(net < 0.0)
     {
      g_lossStreak++;
      g_lastLossTime = (datetime)HistoryDealGetInteger(trans.deal, DEAL_TIME);
      if(InpMaxLossStreak > 0 && g_lossStreak >= InpMaxLossStreak)
        {
         g_pauseUntil = g_lastLossTime + InpPauseMinutes * 60;
         g_lossStreak = 0;
         PrintFormat("OG EA: %d losing closes in a row, pausing new trades until %s.",
                     InpMaxLossStreak, TimeToString(g_pauseUntil));
        }
     }
   else
      if(net > 0.0)
         g_lossStreak = 0;
  }

//+------------------------------------------------------------------+
double OnTester()
  {
   double trades = TesterStatistics(STAT_TRADES);
   double profit = TesterStatistics(STAT_PROFIT);
   double pf     = TesterStatistics(STAT_PROFIT_FACTOR);
   double dd     = TesterStatistics(STAT_EQUITY_DDREL_PERCENT);
   if(trades < 30.0 || profit <= 0.0)
      return(0.0);
   return(MathMin(pf, 5.0) * MathSqrt(trades) / (1.0 + dd / 10.0));
  }

//+------------------------------------------------------------------+
//| Signal on the last closed bar                                     |
//+------------------------------------------------------------------+
void FindSignal(const double atr)
  {
   int need = InpChannelBars + 3;
   MqlRates r[];
   ArraySetAsSeries(r, true);
   if(CopyRates(_Symbol, InpTF, 0, need, r) < need)
      return;

   double ema[], fast[], slow[], rsi[];
   ArraySetAsSeries(ema, true);
   ArraySetAsSeries(fast, true);
   ArraySetAsSeries(slow, true);
   ArraySetAsSeries(rsi, true);
   if(CopyBuffer(g_hEma, 0, 1, 2, ema) < 2)
      return;
   if(CopyBuffer(g_hFast, 0, 1, 2, fast) < 2)
      return;
   if(CopyBuffer(g_hSlow, 0, 1, 1, slow) < 1)
      return;
   if(CopyBuffer(g_hRsi, 0, 1, 1, rsi) < 1)
      return;

   int trend = 0;
   if(fast[0] > slow[0] && fast[0] > fast[1])
      trend = 1;
   else
      if(fast[0] < slow[0] && fast[0] < fast[1])
         trend = -1;
   if(trend == 0)
      return;

   double o1 = r[1].open, h1 = r[1].high, l1 = r[1].low, c1 = r[1].close;
   double range1 = h1 - l1;
   if(range1 <= 0.0)
      return;
   double body1 = MathAbs(c1 - o1);
   double rsi1 = rsi[0];

   if(InpUseBreakout)
     {
      double hi = r[2].high, lo = r[2].low;
      for(int i = 3; i <= InpChannelBars + 1; i++)
        {
         hi = MathMax(hi, r[i].high);
         lo = MathMin(lo, r[i].low);
        }
      bool squeeze = (hi - lo) <= InpSqueezeAtr * atr;
      bool strong  = body1 >= InpBreakBody * range1 && range1 >= InpBreakRangeAtr * atr;
      if(squeeze && strong)
        {
         if(trend > 0 && c1 > hi && c1 > o1 && rsi1 >= InpRsiBuyMin && rsi1 <= InpRsiExhaust)
           {
            g_sigDir = 1;
            g_sigCode = "B";
            return;
           }
         if(trend < 0 && c1 < lo && c1 < o1 && rsi1 <= InpRsiSellMax && rsi1 >= 100.0 - InpRsiExhaust)
           {
            g_sigDir = -1;
            g_sigCode = "B";
            return;
           }
        }
     }

   if(InpUsePullback)
     {
      double near = InpPullbackAtr * atr;
      if(trend > 0 && r[2].low <= ema[1] + near && r[2].close > ema[1] - near &&
         c1 > o1 && c1 > r[2].high && c1 > ema[0] && rsi1 > 50.0 && rsi1 <= InpRsiExhaust)
        {
         g_sigDir = 1;
         g_sigCode = "P";
         return;
        }
      if(trend < 0 && r[2].high >= ema[1] - near && r[2].close < ema[1] + near &&
         c1 < o1 && c1 < r[2].low && c1 < ema[0] && rsi1 < 50.0 && rsi1 >= 100.0 - InpRsiExhaust)
        {
         g_sigDir = -1;
         g_sigCode = "P";
         return;
        }
     }
  }

//+------------------------------------------------------------------+
//| Gates before any new trade                                        |
//+------------------------------------------------------------------+
bool CanOpen(const MqlTick &tick, const double spread, const double atr)
  {
   if(g_dayHalted || g_tradesToday >= InpMaxTradesPerDay)
      return(false);
   if(tick.time < g_pauseUntil)
      return(false);
   if(InpCooldownBars > 0 && g_lastLossTime > 0 &&
      tick.time < g_lastLossTime + InpCooldownBars * PeriodSeconds(InpTF))
      return(false);
   if(!HoursOk(tick.time))
      return(false);
   if(TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) == 0 || MQLInfoInteger(MQL_TRADE_ALLOWED) == 0)
      return(false);
   if((ENUM_SYMBOL_TRADE_MODE)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_MODE) != SYMBOL_TRADE_MODE_FULL)
      return(false);
   if(CountPositions(true) >= InpMaxEaPositions)
      return(false);
   if(CountPositions(false) >= InpMaxSymbolPositions)
      return(false);
   if(InpMaxSpreadPrice > 0.0 && spread > InpMaxSpreadPrice)
      return(false);
   if(spread > InpSpikeMult * g_spreadAvg)
      return(false);
   if(atr < InpMinAtrSpreads * spread)
      return(false);
   return(true);
  }

//+------------------------------------------------------------------+
bool HoursOk(const datetime t)
  {
   MqlDateTime dt;
   TimeToStruct(t, dt);
   int minute = dt.hour * 60 + dt.min;
   if(minute < InpRolloverSkipMin || minute >= 1440 - InpRolloverSkipMin)
      return(false);
   if(InpStartHour < InpEndHour)
      return(dt.hour >= InpStartHour && dt.hour < InpEndHour);
   if(InpStartHour > InpEndHour)
      return(dt.hour >= InpStartHour || dt.hour < InpEndHour);
   return(true);
  }

//+------------------------------------------------------------------+
//| Open one trade (one or two legs), stop and target at the broker   |
//+------------------------------------------------------------------+
void OpenTrade(const int dir, const string code, const MqlTick &tick, const double spread, const double atr)
  {
   double entry    = (dir > 0) ? tick.ask : tick.bid;
   double stopsMin = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * g_point;
   double risk     = MathMax(InpSlAtr * atr, stopsMin + spread + 2.0 * g_tickSize);
   double tp1Dist  = InpTp1R * risk;
   if(tp1Dist < InpMinTpSpreads * spread || tp1Dist <= stopsMin)
      return;

   double sl  = NormPrice((dir > 0) ? entry - risk : entry + risk);
   double tp1 = NormPrice((dir > 0) ? entry + tp1Dist : entry - tp1Dist);
   double tp2 = NormPrice((dir > 0) ? entry + InpTp2R * risk : entry - InpTp2R * risk);

   double lots = LotsFor(dir, entry, sl);
   if(lots <= 0.0)
      return;

   double vmin  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double vstep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   double lot1 = lots, lot2 = 0.0;
   if(InpSplit && lots >= 2.0 * vmin - 1e-9)
     {
      lot1 = NormLots(MathFloor(lots / 2.0 / vstep + 1e-9) * vstep);
      lot2 = NormLots(lots - lot1);
      if(lot1 < vmin - 1e-9 || lot2 < vmin - 1e-9)
        {
         lot1 = lots;
         lot2 = 0.0;
        }
     }
   // A single leg takes the first target when splitting was asked for (protect profit first),
   // or the runner target when it was not.
   double tpSingle = InpSplit ? tp1 : tp2;

   int riskPts = (int)MathRound(risk / g_point);
   ulong dev = (ulong)MathMax(10.0, MathRound(InpDeviationSpreads * spread / g_point));
   g_trade.SetDeviationInPoints(dev);

   if(lot2 > 0.0)
     {
      if(!Send(dir, lot1, sl, tp1, StringFormat("OGEA %s1 r%d", code, riskPts)))
         return;
      g_tradesToday++;
      Send(dir, lot2, sl, tp2, StringFormat("OGEA %s2 r%d", code, riskPts));
     }
   else
     {
      if(Send(dir, lot1, sl, tpSingle, StringFormat("OGEA %s0 r%d", code, riskPts)))
         g_tradesToday++;
     }
  }

//+------------------------------------------------------------------+
bool Send(const int dir, const double lots, const double sl, const double tp, const string comment)
  {
   bool ok = (dir > 0) ? g_trade.Buy(lots, _Symbol, 0.0, sl, tp, comment)
                       : g_trade.Sell(lots, _Symbol, 0.0, sl, tp, comment);
   uint rc = g_trade.ResultRetcode();
   if(!ok || (rc != TRADE_RETCODE_DONE && rc != TRADE_RETCODE_PLACED && rc != TRADE_RETCODE_DONE_PARTIAL))
     {
      PrintFormat("OG EA: %s %.2f lots refused, code %u (%s).", (dir > 0) ? "buy" : "sell",
                  lots, rc, g_trade.ResultRetcodeDescription());
      return(false);
     }
   return(true);
  }

//+------------------------------------------------------------------+
//| Lots for the risk %, using the broker's own profit maths          |
//+------------------------------------------------------------------+
double LotsFor(const int dir, const double entry, const double sl)
  {
   static bool warned = false;
   ENUM_ORDER_TYPE type = (dir > 0) ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   double vmin  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double vmax  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double vstep = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(vstep <= 0.0)
      vstep = vmin;
   if(vstep <= 0.0)
      return(0.0);

   double lots = 0.0;
   if(InpFixedLots > 0.0)
      lots = InpFixedLots;
   else
     {
      double pnl = 0.0;
      if(!OrderCalcProfit(type, _Symbol, 1.0, entry, sl, pnl) || pnl == 0.0)
        {
         double tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
         if(tv <= 0.0)
            tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
         pnl = -MathAbs(entry - sl) / g_tickSize * tv;
        }
      double lossPerLot = MathAbs(pnl);
      if(lossPerLot <= 0.0)
         return(0.0);
      lots = AccountInfoDouble(ACCOUNT_EQUITY) * InpRiskPct / 100.0 / lossPerLot;
     }

   lots = MathMin(lots, InpMaxLots);
   if(vmax > 0.0)
      lots = MathMin(lots, vmax);
   lots = MathFloor(lots / vstep + 1e-9) * vstep;
   if(lots < vmin - 1e-9)
     {
      if(InpFixedLots <= 0.0)
        {
         if(!warned)
            Print("OG EA: the risk % is below the smallest lot for this stop; trades are skipped.");
         warned = true;
         return(0.0);
        }
      lots = vmin;
     }
   lots = NormLots(lots);

   double margin = 0.0;
   if(OrderCalcMargin(type, _Symbol, lots, entry, margin) &&
      margin > AccountInfoDouble(ACCOUNT_MARGIN_FREE) * 0.8)
      return(0.0);
   return(lots);
  }

//+------------------------------------------------------------------+
//| Manage open EA positions: early cut, time stop, breakeven, trail  |
//+------------------------------------------------------------------+
void ManagePositions(const MqlTick &tick, const double atr, const bool newBar)
  {
   double spread   = tick.ask - tick.bid;
   bool   spike    = spread > InpSpikeMult * g_spreadAvg;
   double stopsMin = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * g_point;
   double freeze   = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_FREEZE_LEVEL) * g_point;
   double gap      = MathMax(stopsMin, freeze);

   double ema1 = 0.0, c1 = 0.0;
   bool haveEma = false;
   if(newBar)
     {
      double e[];
      ArraySetAsSeries(e, true);
      if(CopyBuffer(g_hEma, 0, 1, 1, e) == 1)
        {
         ema1 = e[0];
         c1 = iClose(_Symbol, InpTF, 1);
         haveEma = (c1 > 0.0);
        }
     }

   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
         continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;

      bool     isBuy  = ((ENUM_POSITION_TYPE)PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY);
      double   open   = PositionGetDouble(POSITION_PRICE_OPEN);
      double   sl     = PositionGetDouble(POSITION_SL);
      double   tp     = PositionGetDouble(POSITION_TP);
      datetime opened = (datetime)PositionGetInteger(POSITION_TIME);
      double   risk   = RiskOf(PositionGetString(POSITION_COMMENT), open, sl, atr);
      if(risk <= 0.0)
         continue;

      double px  = isBuy ? tick.bid : tick.ask;
      double inR = (isBuy ? px - open : open - px) / risk;

      if(newBar)
        {
         int bars = iBarShift(_Symbol, InpTF, opened, false);
         bool trendLost = haveEma && (isBuy ? c1 < ema1 : c1 > ema1);
         if(InpEarlyCutBars > 0 && bars >= InpEarlyCutBars && inR <= -InpEarlyCutR && trendLost)
           {
            ClosePos(ticket, "early cut");
            continue;
           }
         if(InpMaxBars > 0 && bars >= InpMaxBars && inR < InpTimeStopR)
           {
            ClosePos(ticket, "time stop");
            continue;
           }
        }

      if(spike)
         continue; // never tighten a stop into a spread spike

      double newSl = sl;
      if(inR >= InpBeTriggerR)
        {
         double be = isBuy ? open + InpBeLockR * risk : open - InpBeLockR * risk;
         if(isBuy ? be > newSl : (newSl == 0.0 || be < newSl))
            newSl = be;
        }
      if(inR >= InpTrailStartR)
        {
         double tr = isBuy ? tick.bid - InpTrailAtr * atr : tick.ask + InpTrailAtr * atr;
         if(isBuy ? tr > newSl : (newSl == 0.0 || tr < newSl))
            newSl = tr;
        }
      if(newSl == sl || newSl == 0.0)
         continue;
      newSl = NormPrice(newSl);

      double minStep = MathMax(g_tickSize, 0.05 * risk);
      if(sl != 0.0 && (isBuy ? newSl - sl : sl - newSl) < minStep)
         continue;
      if(isBuy ? (tick.bid - newSl) <= gap : (newSl - tick.ask) <= gap)
         continue;
      if(freeze > 0.0 && sl != 0.0 && (isBuy ? tick.bid - sl : sl - tick.ask) <= freeze)
         continue;
      if(!g_trade.PositionModify(ticket, newSl, tp))
         PrintFormat("OG EA: stop move on #%I64u refused, code %u.", ticket, g_trade.ResultRetcode());
     }
  }

//+------------------------------------------------------------------+
//| 1R in price, kept in the order comment ("OGEA B1 r1734")          |
//+------------------------------------------------------------------+
double RiskOf(const string comment, const double open, const double sl, const double atr)
  {
   int p = StringFind(comment, " r");
   if(p >= 0)
     {
      long pts = StringToInteger(StringSubstr(comment, p + 2));
      if(pts > 0)
         return((double)pts * g_point);
     }
   double d = MathAbs(open - sl);
   if(sl > 0.0 && d >= 0.5 * InpSlAtr * atr)
      return(d);
   return(InpSlAtr * atr);
  }

//+------------------------------------------------------------------+
void ClosePos(const ulong ticket, const string why)
  {
   if(g_trade.PositionClose(ticket))
      PrintFormat("OG EA: closed #%I64u (%s).", ticket, why);
   else
      PrintFormat("OG EA: close of #%I64u (%s) refused, code %u.", ticket, why, g_trade.ResultRetcode());
  }

//+------------------------------------------------------------------+
void CloseAll(const string why)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
         continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      ClosePos(ticket, why);
     }
  }

//+------------------------------------------------------------------+
int CountPositions(const bool eaOnly)
  {
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
         continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol)
         continue;
      if(eaOnly && (ulong)PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      n++;
     }
   return(n);
  }

//+------------------------------------------------------------------+
//| New server day: reset the day's counters                          |
//+------------------------------------------------------------------+
void CheckDay(const datetime now)
  {
   datetime day = (datetime)((long)now - (long)now % 86400);
   if(day == g_dayStart)
      return;
   g_dayStart = day;
   g_dayStartBalance = AccountInfoDouble(ACCOUNT_BALANCE);
   g_tradesToday = 0;
   g_dayHalted = false;
  }

//+------------------------------------------------------------------+
//| This EA's result today (closed + open) against the day limits     |
//+------------------------------------------------------------------+
void CheckDailyLimits()
  {
   if(g_dayStartBalance <= 0.0)
      return;
   double pnl = 0.0;
   if(HistorySelect(g_dayStart, TimeCurrent() + 60))
     {
      int n = HistoryDealsTotal();
      for(int i = 0; i < n; i++)
        {
         ulong d = HistoryDealGetTicket(i);
         if(d == 0)
            continue;
         if((ulong)HistoryDealGetInteger(d, DEAL_MAGIC) != InpMagic)
            continue;
         if(HistoryDealGetString(d, DEAL_SYMBOL) != _Symbol)
            continue;
         pnl += HistoryDealGetDouble(d, DEAL_PROFIT) + HistoryDealGetDouble(d, DEAL_SWAP) +
                HistoryDealGetDouble(d, DEAL_COMMISSION);
        }
     }
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0)
         continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol)
         continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      pnl += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
     }

   if(InpDailyLossPct > 0.0 && pnl <= -g_dayStartBalance * InpDailyLossPct / 100.0)
     {
      if(!g_dayHalted)
        {
         PrintFormat("OG EA: daily loss limit reached (%.2f), closing and stopping for today.", pnl);
         CloseAll("daily loss limit");
        }
      g_dayHalted = true;
      return;
     }
   if(InpDailyTargetPct > 0.0 && pnl >= g_dayStartBalance * InpDailyTargetPct / 100.0 && !g_dayHalted)
     {
      PrintFormat("OG EA: daily target reached (%.2f), no new trades today.", pnl);
      g_dayHalted = true;
     }
  }

//+------------------------------------------------------------------+
bool ReadAtr(double &atr)
  {
   double a[];
   ArraySetAsSeries(a, true);
   if(CopyBuffer(g_hAtr, 0, 1, 1, a) != 1)
      return(false);
   atr = a[0];
   return(atr > 0.0);
  }

//+------------------------------------------------------------------+
double NormPrice(const double p)
  {
   return(NormalizeDouble(MathRound(p / g_tickSize) * g_tickSize, g_digits));
  }

//+------------------------------------------------------------------+
double NormLots(const double lots)
  {
   double step = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   int d = 0;
   while(d < 8 && step > 0.0 && MathAbs(step * MathPow(10.0, d) - MathRound(step * MathPow(10.0, d))) > 1e-8)
      d++;
   return(NormalizeDouble(lots, d));
  }
//+------------------------------------------------------------------+
