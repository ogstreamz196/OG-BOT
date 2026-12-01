// The bot's test account mirrors the Boss's copier (the Boss, 2026-11-12:
// "whatever settings I do inside the copy trade bot, make it reflect inside
// the signal group without announcing the change; this helps me see what's
// happening to my real account"). Each new trade's test-account lot is the
// lot the copier would take under site_content "copy.settings" (copierLot),
// and it's not taken when the copier wouldn't take it (copierSkips). Nothing
// is posted when a setting changes: the next trades simply follow it. The
// bot's own lot is kept as feeds.paper.botLots, which the copy feed sends,
// so the copier never applies its multiplier twice. Never throws.
import { copierBalance, copierLot, copierSkips, copySettings } from "./copy-feed";

type Admin = any;

/**
 * Whether the Boss's high-frequency switch is on (site_content "copy.settings"),
 * for the posting side: more trades at once and shorter waits (hftConcurrency).
 * Cached 15 seconds; off on any error.
 */
export async function hftOn(): Promise<boolean> {
  try {
    const { cached } = await import("./server-cache");
    return await cached("copy-settings-hft", 15_000, async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await supabaseAdmin
        .from("site_content")
        .select("value")
        .eq("key", "copy.settings")
        .maybeSingle();
      return copySettings((data as { value?: string } | null)?.value).hft === true;
    });
  } catch {
    return false;
  }
}

/**
 * Rebate mode (the Boss, 2026-11-29: more trades for the broker's rebate):
 * the old safety stop switch (copy.settings.useBrokerStop) set to off. In
 * rebate mode a trade that's in profit after the spread gets a trailing stop
 * at once (rebateTrailStart), so more trades end as wins, and new trades open
 * on the 1-minute reversal. No balance rule on gold (the Boss, 2026-11-30).
 * Cached 15 seconds; off on
 * any error or when the switch has never been set.
 */
export async function quickProfitOn(): Promise<boolean> {
  try {
    const { cached } = await import("./server-cache");
    return await cached("copy-settings-quick", 15_000, async () => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await supabaseAdmin
        .from("site_content")
        .select("value")
        .eq("key", "copy.settings")
        .maybeSingle();
      return quickProfitMode(copySettings((data as { value?: string } | null)?.value));
    });
  } catch {
    return false;
  }
}

/** Whether these copier settings mean quick-profit mode (safety stop off). Pure. */
export function quickProfitMode(s: { useBrokerStop?: boolean }): boolean {
  return s.useBrokerStop === false;
}

/** Whether rebate mode applies to this market: every market, gold included, with no balance rule (the Boss, 2026-11-30). Pure. */
export function rebateAllowed(_market: string, _balance: number | null): boolean {
  return true;
}

/**
 * Rebate mode's trailing stop (the Boss, 2026-11-29: "instead of closing it
 * as soon as it hits profit, immediately trail with the stop loss as soon as
 * it's in profit, spreads included"): once the price it would close at (a
 * buy on the bid, a sell on the ask) is two spreads past the entry, the stop
 * goes one spread past the entry (a win after the spread) and the
 * tracker's gain trail follows the price from there, never back. The stop,
 * or null while it isn't that far yet. Pure.
 */
import { MIN_STOP_SPREADS } from "./risk-sizing";

export function rebateTrailStart(
  direction: "BUY" | "SELL",
  entry: number,
  mid: number,
  half: number,
): number | null {
  if (!Number.isFinite(mid) || !Number.isFinite(entry) || entry <= 0) return null;
  const side = direction === "BUY" ? 1 : -1;
  // No spread known: a hair (0.01%) so it still clears the costs.
  const spread = Math.max(2 * Math.max(0, half), entry * 0.0001);
  const closeGain = (mid - side * Math.max(0, half) - entry) * side;
  // The stop sits a spread past the entry (a win after the spread) and at least MIN_STOP_SPREADS
  // spreads behind the price it would close at, so a market close isn't triggered by the spread alone.
  if (closeGain < (1 + MIN_STOP_SPREADS) * spread) return null;
  return entry + side * spread;
}

/** The balance rebate mode goes by: the trading account's, else the test account's. */
export async function rebateBalance(admin: Admin): Promise<number | null> {
  try {
    const { cached } = await import("./server-cache");
    return await cached("rebate-balance", 60_000, async () => {
      const { realBalance } = await import("./mt5-autotrade.server");
      const real = await realBalance(admin).catch(() => null);
      if (real != null) return real;
      const pa = await import("./paper-account.server");
      const state = await pa.paperState(admin).catch(() => null);
      return state ? await pa.paperBalance(admin, state).catch(() => null) : null;
    });
  } catch {
    return null;
  }
}

/**
 * Whether a running trade is in profit at the price it would close at: a buy
 * on the bid, a sell on the ask (`half` is half Vantage's spread, `mid` the
 * mid price). Pure.
 */
export function inProfitAfterSpread(
  direction: "BUY" | "SELL",
  entry: number,
  mid: number,
  half: number,
): boolean {
  if (!Number.isFinite(mid) || !Number.isFinite(entry)) return false;
  return direction === "BUY" ? mid - half > entry : mid + half < entry;
}

export async function mirrorCopier(
  admin: Admin,
  o: {
    market: string;
    botLots: number;
    confidence?: number | null;
    manual?: boolean;
    balance?: number | null;
    entry?: number | null;
    stop?: number | null;
  },
): Promise<{ lots: number; why?: string }> {
  try {
    if (!(o.botLots > 0)) return { lots: o.botLots };
    const { data } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.settings")
      .maybeSingle();
    const raw = (data as { value?: string } | null)?.value;
    if (!raw) return { lots: o.botLots };
    const s = copySettings(raw);
    // The copier's open trades: the trade bot's running trades the test account took.
    const { chatPurgedAt } = await import("./signal-chat.server");
    const purgedAt = await chatPurgedAt().catch(() => null);
    const since = Math.max(
      purgedAt == null ? 0 : new Date(purgedAt).getTime() || 0,
      Date.now() - 24 * 3600_000,
    );
    const { data: open } = await admin
      .from("trade_signals")
      .select("feeds")
      .eq("sender_worker", "trade")
      .in("status", ["open", "tp1", "tp2"])
      .gte("created_at", new Date(since).toISOString())
      .limit(200);
    const openCopied = ((open ?? []) as { feeds: { paper?: { lots?: number } } | null }[]).filter(
      (r) => Number(r.feeds?.paper?.lots) > 0,
    ).length;
    const skip = copierSkips(s, o.market, openCopied);
    if (skip) return { lots: 0, why: `not copied: ${skip}` };
    // The gold balance rule on the real account's balance when the copier has
    // reported it lately, else the test account's.
    const { data: bal } = await admin
      .from("site_content")
      .select("value")
      .eq("key", "copy.balance")
      .maybeSingle();
    const real = copierBalance((bal as { value?: string } | null)?.value, Date.now());
    return { lots: copierLot(s, { ...o, balance: real ?? o.balance }) };
  } catch {
    return { lots: o.botLots };
  }
}
