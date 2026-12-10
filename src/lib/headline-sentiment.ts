// Market headlines from the hub (ogbot-news, filled by an Apify Google News actor), scored into a small, cautious
// signal input. The economic calendar (trade-signal-extras.ts) covers the SCHEDULED numbers; this covers the
// UNSCHEDULED moves the calendar never sees: a war headline that sends gold up, a rate-cut surprise that sells the
// dollar, an exchange hack that dumps crypto. Everything here is pure so it can be tested, and deliberately
// conservative: it only takes a side when a clear, fresh cluster of headlines agrees, and it goes quiet (push 0, no
// shock) the moment the news is mixed, old or missing. When the hub sends nothing — no Apify token, credit paused, the
// actor returned nothing — there are no headlines and the signals carry on exactly as before.
import type { Instrument } from "./trade-signal";

export type Headline = {
  /** When the article was published (ms). */
  at: number;
  /** Which search produced it: "gold", "usd" or "crypto". */
  topic: string;
  title: string;
  url?: string | null;
  source?: string | null;
};

/** How recent a headline must be to steer a trade (minutes), and how recent a shock must be to sit a trade out. */
export const HEADLINE_WINDOW_MIN = 90;
export const SHOCK_WINDOW_MIN = 25;

/** Sudden, violent or market-halting events: these whip price through stops whichever way the trade is facing. */
const SHOCK =
  /\b(war|invasion|invade[sd]?|missile|air ?strike|nuclear|terror|coup|martial law|state of emergency|emergency (?:rate|meeting|cut|hike)|bank run|collaps\w*|bankrupt\w*|default\w*|hack\w*|exploit\w*|breach|halts? trading|circuit breaker|flash crash|plunge[sd]?|crash\w*)\b/i;

/** Risk-off (safe-haven bid: gold up, crypto and stocks down). */
const RISK_OFF =
  /\b(war|invasion|conflict|escalat\w*|crisis|recession|selloff|sell-off|plunge|crash|turmoil|fear|flight to safety|safe[- ]haven|downgrad\w*|default|contagion|panic)\b/i;
/** Risk-on (appetite for risk: crypto and stocks up, safe-haven bid fades). */
const RISK_ON =
  /\b(rally|rallie|record high|all-time high|surge|soar|jump|rebound|optimis\w*|risk appetite|relief|ceasefire|truce|deal reached)\b/i;

/** A stronger dollar (hawkish Fed, hot data): dollar-priced assets down, USD pairs up. */
const USD_STRONG =
  /\b(rate hike|hike[sd]? rates?|hawkish|hotter[- ]than[- ]expected|sticky inflation|inflation (?:jump|rise|accelerat|hot)\w*|strong jobs|higher for longer|dollar (?:surge|jump|rally|climb)\w*|yields? (?:surge|jump|spike)\w*)\b/i;
/** A weaker dollar (dovish Fed, soft data): dollar-priced assets up, USD pairs down. */
const USD_WEAK =
  /\b(rate cut|cut[s]? rates?|dovish|cooler[- ]than[- ]expected|inflation (?:cool|ease|slow|fall)\w*|weak jobs|soft(?:er)? jobs|rising unemployment|fed pivot|dollar (?:fall|drop|slide|weaken)\w*|yields? (?:fall|drop|slide)\w*)\b/i;

export type HeadlineRead = {
  shock: boolean;
  /** Risk tone: +1 risk-on, -1 risk-off, 0 none/mixed. */
  risk: -1 | 0 | 1;
  /** Dollar tone: +1 stronger, -1 weaker, 0 none/mixed. */
  usd: -1 | 0 | 1;
};

/** Reads one headline's tone from its wording. Pure. */
export function classifyHeadline(title: string): HeadlineRead {
  const t = String(title ?? "");
  const axis = (hi: RegExp, lo: RegExp): -1 | 0 | 1 => {
    const up = hi.test(t);
    const down = lo.test(t);
    return up === down ? 0 : up ? 1 : -1;
  };
  return { shock: SHOCK.test(t), risk: axis(RISK_ON, RISK_OFF), usd: axis(USD_STRONG, USD_WEAK) };
}

/** The topics whose headlines can move this market. Keeps crypto headlines off gold, and so on. */
export function headlineTopics(inst: Instrument): string[] {
  if (inst.asset === "crypto") return ["crypto", "usd"];
  if (inst.asset === "metal") return ["gold", "usd"];
  return ["usd"];
}

/** Which way one headline's tone pushes this market's price: +1 up, -1 down, 0 no clear link. Pure. */
export function marketPushFor(inst: Instrument, read: HeadlineRead): number {
  let score = 0;
  if (inst.asset === "metal") {
    // Gold: safe-haven bid lifts it; a stronger dollar weighs on it.
    score += -read.risk; // risk-off (-1) -> +1
    score += -read.usd;
  } else if (
    inst.asset === "crypto" ||
    inst.asset === "stock" ||
    (inst.asset === "index" && /^(US30|US500|NAS100)$/.test(inst.code))
  ) {
    // Crypto, US stocks and US stock indices: risk appetite lifts them; a stronger dollar weighs a little.
    score += read.risk;
    score += -read.usd;
  } else if (inst.asset === "index") {
    // Other indices react to their own risk tone, not the dollar.
    score += read.risk;
  } else if (inst.asset === "forex") {
    // A dollar move, read through the pair (base USD -> same way, quote USD -> opposite).
    if (inst.code.slice(0, 3) === "USD") score += read.usd;
    else if (inst.code.slice(3, 6) === "USD") score += -read.usd;
  }
  return Math.max(-1, Math.min(1, score));
}

export type HeadlinePush = {
  /** Which way the fresh headline cluster leans: +1 up, -1 down, 0 none or mixed. */
  push: -1 | 0 | 1;
  /** A couple of the headlines behind it, newest first, in plain words. */
  notes: string[];
};

/** Only headlines on this market's topics, published in the last `windowMin` minutes. */
function relevant(
  headlines: Headline[],
  inst: Instrument,
  now: number,
  windowMin: number,
): Headline[] {
  const topics = new Set(headlineTopics(inst));
  return headlines
    .filter((h) => topics.has(h.topic) && h.at <= now + 60_000 && h.at >= now - windowMin * 60_000)
    .sort((a, b) => b.at - a.at);
}

/** The fresh headline cluster's lean for this market. Pure, and quiet unless the cluster clearly agrees. */
export function headlinePush(headlines: Headline[], inst: Instrument, now: number): HeadlinePush {
  const fresh = relevant(headlines, inst, now, HEADLINE_WINDOW_MIN);
  let score = 0;
  const behind: string[] = [];
  for (const h of fresh) {
    const p = marketPushFor(inst, classifyHeadline(h.title));
    if (p !== 0) {
      score += p;
      if (behind.length < 3) behind.push(h.title.slice(0, 120));
    }
  }
  // Need a clear two-headline lean, not a single stray match, and not a 1-1 tug of war.
  const push: -1 | 0 | 1 = score >= 2 ? 1 : score <= -2 ? -1 : 0;
  return { push, notes: push ? behind : [] };
}

/** The headline check for a trade: does the fresh cluster lean the way it's going? Null when there's no clear lean. */
export function headlineVerdict(
  direction: "BUY" | "SELL",
  push: -1 | 0 | 1,
): "with" | "against" | null {
  if (!push) return null;
  return (direction === "BUY") === push > 0 ? "with" : "against";
}

/** A sudden breaking shock on this market's topics in the last few minutes, or null. Used to sit a trade out. Pure. */
export function freshShock(headlines: Headline[], inst: Instrument, now: number): string | null {
  const hit = relevant(headlines, inst, now, SHOCK_WINDOW_MIN).find(
    (h) => classifyHeadline(h.title).shock,
  );
  return hit
    ? `Breaking news right now ("${hit.title.slice(0, 100)}"): price can gap through stops, so I'm sitting it out.`
    : null;
}

/**
 * A catalyst is both news sources agreeing: the economic calendar's released surprise (newsVerdict) AND the fresh
 * headline cluster (headlineVerdict). Two independent reads pointing the same way is a real fundamental push, so a
 * clean chart setup going with it is allowed a little more reach (more signals), and one going against it is sat out
 * even when the chart still looks fine (block the losers). One source alone only nudges confidence like any other
 * check; it never blocks or creates a signal on its own. Pure.
 */
export const CATALYST_BONUS = 3;
export function catalystFrom(
  news: "with" | "against" | "flat" | null | undefined,
  headline: "with" | "against" | "flat" | null | undefined,
): "aligned" | "opposed" | null {
  if (news === "with" && headline === "with") return "aligned";
  if (news === "against" && headline === "against") return "opposed";
  return null;
}

/** The hub's headlines (ogbot-news GET ?feed=headlines) as Headline[]. Empty when it isn't the expected shape. Pure. */
export function parseHubHeadlines(json: unknown): Headline[] {
  const rows = (json as { headlines?: unknown } | null)?.headlines;
  if (!Array.isArray(rows)) return [];
  const out: Headline[] = [];
  for (const r of rows as Record<string, unknown>[]) {
    const at = Number(r?.at);
    const title = String(r?.title ?? "")
      .replace(/\s+/g, " ")
      .trim();
    const topic = String(r?.topic ?? "").toLowerCase();
    if (!Number.isFinite(at) || !title || !topic) continue;
    out.push({
      at,
      topic,
      title,
      url: r?.url == null ? null : String(r.url),
      source: r?.source == null ? null : String(r.source),
    });
  }
  return out;
}
