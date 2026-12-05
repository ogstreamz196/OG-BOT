// The Results page's data: the signal record (read-only, any signed-in member) and their own copied
// trades. The Boss's own trades are his MetaApi account's (mt5_trades), everyone else's come from
// their OG SIGNAL BOT (copier-keys: it reports its closed trades about once a minute).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CopiedTrade } from "./copier-keys";
import type { MyTradesView, SignalsView } from "./results-page";

async function isBossUser(supabase: unknown, userId: string): Promise<boolean> {
  const sb = supabase as {
    rpc: (
      fn: "has_role",
      args: { _user_id: string; _role: string },
    ) => Promise<{ data: boolean | null }>;
  };
  try {
    const [admin, boss] = await Promise.all([
      sb.rpc("has_role", { _user_id: userId, _role: "admin" }),
      sb.rpc("has_role", { _user_id: userId, _role: "boss" }),
    ]);
    return !!admin.data || !!boss.data;
  } catch {
    return false;
  }
}

export type ResultsPayload = {
  signals: SignalsView | null;
  mine: MyTradesView | null;
  /** Where "mine" comes from: the member's bot, the Boss's account, or nothing yet. */
  source: "bot" | "account" | "none";
};

export const getResults = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ResultsPayload> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { cached } = await import("./server-cache");
    const { signalRecordDetail } = await import("./signal-record.server");
    const { spreadModel, typicalSpread } = await import("./broker-quotes.server");
    const { signalsView, myTradesView } = await import("./results-page");
    // The record is the same for everyone: worked out at most once a minute.
    const detail = await cached("results-page-record", 60_000, () =>
      signalRecordDetail(supabaseAdmin),
    ).catch(() => null);
    const model = await spreadModel().catch(() => null);
    const signals = detail
      ? signalsView(detail.record, detail.settled, (market, at) =>
          model ? typicalSpread(model, market, at) : null,
        )
      : null;

    const since = detail?.record.since ?? null;
    const boss = await isBossUser(context.supabase, context.userId);
    let trades: CopiedTrade[] = [];
    let source: ResultsPayload["source"] = "none";
    try {
      const { myCopiedTrades } = await import("./copier-keys.server");
      trades = await myCopiedTrades(supabaseAdmin, context.userId);
      if (trades.length) source = "bot";
    } catch {
      /* no key yet */
    }
    if (!trades.length && boss) {
      const { data } = await supabaseAdmin
        .from("mt5_trades")
        .select("id, ticket, symbol, direction, profit, closed_at")
        .eq("status", "closed")
        .not("profit", "is", null)
        .not("closed_at", "is", null)
        .order("closed_at", { ascending: false })
        .limit(1000);
      trades = ((data ?? []) as {
        id: string;
        ticket: string | null;
        symbol: string;
        direction: "BUY" | "SELL";
        profit: number | string;
        closed_at: string;
      }[]).map((t) => ({
        id: t.ticket ?? t.id,
        symbol: t.symbol,
        direction: t.direction,
        net: Number(t.profit) || 0,
        at: t.closed_at,
      }));
      if (trades.length) source = "account";
    }
    const mine = trades.length ? myTradesView(trades, since) : null;
    return { signals, mine: mine?.trades ? mine : null, source: mine?.trades ? source : "none" };
  });
