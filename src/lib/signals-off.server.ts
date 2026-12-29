// Whether the signals are off with nothing live (signals-off.ts), read at most every 30 seconds. Server only.
import { signalsOff, signalsQuiet } from "./signals-off";

const KEEP_MS = 30_000;
type State = { quiet: boolean; handTrades: boolean };
const BUSY: State = { quiet: false, handTrades: true };
let last: { exp: number; value: Promise<State> } | null = null;

async function read(): Promise<State> {
  const { engineConfig } = await import("./engine-config.server");
  const posting = (await engineConfig()).group.posting;
  if (posting) return BUSY;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { copySettings } = await import("./copy-feed");
  const { ACTIVE_STATUSES } = await import("./trade-signal-outcome");
  const cs = await supabaseAdmin
    .from("site_content")
    .select("value")
    .eq("key", "copy.settings")
    .maybeSingle();
  if (cs.error) return BUSY;
  const copy = copySettings((cs.data as { value?: string } | null)?.value);
  const eaMode = copy.eaMode === true;
  if (!signalsOff(posting, eaMode)) return BUSY;
  const [signals, trades] = await Promise.all([
    supabaseAdmin
      .from("trade_signals")
      .select("id", { count: "exact", head: true })
      .in("status", [...ACTIVE_STATUSES] as never),
    supabaseAdmin
      .from("mt5_trades" as never)
      .select("id", { count: "exact", head: true })
      .in("status" as never, ["pending", "open"] as never),
  ]);
  const quiet = signalsQuiet({
    posting,
    eaMode,
    liveSignals: signals.error ? null : signals.count,
    liveTrades: trades.error ? null : trades.count,
  });
  return { quiet, handTrades: copy.metaTradeSl !== false };
}

function state(): Promise<State> {
  if (!last || last.exp <= Date.now())
    last = { exp: Date.now() + KEEP_MS, value: read().catch(() => BUSY) };
  return last.value;
}

/** True when the signals are off and nothing is live: no practice and no news calls. Never throws. */
export async function signalsAreQuiet(): Promise<boolean> {
  return (await state()).quiet;
}

/**
 * Quiet for prices and spreads too: not while the bot trails the stops of trades the Boss opens by hand
 * (metaTradeSl), which needs both.
 */
export async function pricesAreQuiet(): Promise<boolean> {
  const s = await state();
  return s.quiet && !s.handTrades;
}

/** The same, only inside the PC engine: there every call is a timer's; on the website a person asked. */
export async function engineIsQuiet(): Promise<boolean> {
  return process.env.OG_ENGINE_LOCAL_SECRET ? pricesAreQuiet() : false;
}
