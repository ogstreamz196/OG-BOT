// OG B0T's trading desk: every free AI that's wired in reads the same live
// chart data, each with its own job, then a chief makes the final call.
//
// Wave 1: the Trend and Levels analysts read the chart. Wave 2: the Momentum
// and Risk analysts read it too, with wave 1's findings in front of them.
// The chief sees everything and picks BUY or SELL. Nobody is limited to their
// own job: each sees all the data and may use the others' findings; the job
// is only what they focus on.
//
// The AIs only choose a direction and explain it. Every price (entry, stop,
// targets) is still worked out in code, so pips and results stay exact.
// Only free tiers are used (free Google keys for the chief), never the paid
// Gemini key nor OpenRouter (kept for the group roasts), and any failure
// falls back to the engine's own card.
import {
  freeFallbackTargets,
  loadAiKeys,
  logAiUsage,
  POLL_NO_KEY_URL,
  type AiChatTarget,
} from "./ai-endpoint.server";
import { envKey } from "@/lib/key-names";

export type DeskLean = "BUY" | "SELL" | "WAIT";
export type DeskFinding = { role: DeskRoleId; lean: DeskLean; conviction: number; finding: string };
export type DeskDecision = {
  direction: "BUY" | "SELL";
  call: string;
  findings: DeskFinding[];
  /** No chief answered, so the analysts' weighted vote decided. */
  byVote?: boolean;
  /** The chief's take profit, inside the safe band it was given (see TakeProfitBand). */
  tp?: number;
};

/** The safe band the chief may pick a take profit from, for one side. */
export type TakeProfitBand = { direction: "BUY" | "SELL"; lo: number; hi: number; quick: number };

type DeskRoleId = "trend" | "levels" | "momentum" | "risk";
type DeskRole = { id: DeskRoleId; title: string; emoji: string; focus: string; model: RegExp };

export const DESK_ROLES: DeskRole[] = [
  {
    id: "trend",
    title: "Trend",
    emoji: "📈",
    focus:
      "the trend on every timeframe: EMAs (20/50/200), higher or lower highs and lows, and which way the bigger timeframe is pushing",
    model: /gpt-oss/,
  },
  {
    id: "levels",
    title: "Levels",
    emoji: "🧱",
    focus:
      "support, resistance and the recent highs and lows: where price is sitting, how much room it has to run, and whether the stop and targets are on sensible levels",
    model: /qwen/,
  },
  {
    id: "momentum",
    title: "Momentum",
    emoji: "⚡",
    focus:
      "RSI, MACD, ADX and volume: is the move just starting, still strong, or running out of steam right now",
    // Not OpenRouter's model (kept for the group roasts): Groq's GPT-OSS.
    model: /gpt-oss/,
  },
  {
    id: "risk",
    title: "Risk",
    emoji: "📰",
    focus:
      "what could wreck the trade: high-impact news, the headlines, the trading session, choppy conditions and the cautions in the data",
    model: /gemini/,
  },
];

const CALL_TIMEOUT_MS = 8_000;
const DESK_BUDGET_MS = 22_000;
const GEMINI_OPENAI_URL =
  "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";

/** Free Google AI Studio keys, for the chief. */
function freeGeminiTargets(): AiChatTarget[] {
  return [
    "FREE_GEMINI_API_KEY_1",
    "FREE_GEMINI_API_KEY_2",
    "FREE_GEMINI_API_KEY_3",
    "FREE_GEMINI_API_KEY_4",
  ]
    .map((env) => envKey(env))
    .filter((k): k is string => !!k)
    .map((key) => ({
      url: GEMINI_OPENAI_URL,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      model: "gemini-flash-latest",
      provider: "gemini" as const,
      free: true,
    }));
}

/** Pulls the first {...} out of a model's reply. */
export function parseJsonReply(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const oneLine = (s: unknown, max: number) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, max);

async function ask(
  target: AiChatTarget,
  system: string,
  user: string,
  outer: AbortSignal,
): Promise<Record<string, unknown> | null> {
  const signal = AbortSignal.any([outer, AbortSignal.timeout(CALL_TIMEOUT_MS)]);
  const res = await fetch(target.url, {
    method: "POST",
    headers: target.headers,
    body: JSON.stringify({
      model: target.model,
      temperature: 0.3,
      max_tokens: 400,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal,
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string } }[];
  } | null;
  return parseJsonReply(data?.choices?.[0]?.message?.content ?? "");
}

/** Tries the given targets in order until one answers with JSON. */
async function askAny(
  targets: AiChatTarget[],
  system: string,
  user: string,
  outer: AbortSignal,
): Promise<Record<string, unknown> | null> {
  for (const t of targets) {
    if (outer.aborted) return null;
    const out = await ask(t, system, user, outer).catch(() => null);
    if (out) {
      // Every desk answer shows in the Boss's AI usage panel (it used to be invisible).
      logAiUsage({ feature: "signal_desk", provider: t.provider, model: t.model });
      return out;
    }
  }
  return null;
}

/**
 * The graphics card gets the chart first and the analyst's job last: every analyst then starts with the same words,
 * which the card has already read, so the second answer takes about half the time. Pure.
 */
export function localMessages(system: string, user: string, gpu: boolean) {
  return gpu
    ? [
        { role: "system", content: user },
        { role: "user", content: system },
      ]
    : [
        { role: "system", content: system },
        { role: "user", content: user },
      ];
}

/**
 * One answer from the PC's free AI (local-ai.ts), if it's there and not busy, within its own time limit.
 * Null means "ask online" (also on the website, where there is no local AI). Never throws.
 */
async function askLocal(
  system: string,
  user: string,
  outer: AbortSignal,
  deadline: number,
): Promise<Record<string, unknown> | null> {
  const { leaseLocalAi, trimForLocal, localTimeLeft } = await import("./local-ai");
  const lease = leaseLocalAi();
  if (!lease) return null;
  // Only when it can finish with time to spare for the rest of the desk.
  const ms = localTimeLeft(lease.ai.timeoutMs, deadline);
  if (ms === null) {
    lease.release();
    return null;
  }
  try {
    const signal = AbortSignal.any([outer, AbortSignal.timeout(ms)]);
    const res = await fetch(lease.ai.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: lease.ai.model,
        temperature: 0.3,
        max_tokens: 120,
        messages: localMessages(system, trimForLocal(user, lease.ai.chars), lease.ai.name === "gpu"),
      }),
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
    } | null;
    const out = parseJsonReply(data?.choices?.[0]?.message?.content ?? "");
    if (out)
      logAiUsage({
        feature: "signal_desk",
        provider: lease.ai.name === "gpu" ? "local-gpu" : "local",
        model: lease.ai.model,
      });
    return out;
  } catch {
    return null;
  } finally {
    lease.release();
  }
}

/** Each role's preferred model first, then the rest of the free models. */
function rolesWithTargets(free: AiChatTarget[]) {
  return DESK_ROLES.map((role) => {
    const mine = free.filter((t) => role.model.test(t.model));
    const rest = free.filter((t) => !role.model.test(t.model));
    return { role, targets: [...mine, ...rest].slice(0, 3) };
  });
}

function analystPrompt(role: DeskRole, market: string): string {
  return (
    `You are the ${role.title} analyst on OG B0T's trading desk, reading ${market}. ` +
    `Your job is to focus on ${role.focus}. You can see all the chart data and any findings from the rest of the desk; use whatever helps. ` +
    `Say which way price is most likely to go in the next hour. Only use the numbers given; never invent prices. ` +
    `Reply with ONLY JSON: {"lean":"BUY"|"SELL"|"WAIT","conviction":0-100,"finding":"one plain sentence, max 22 words"}`
  );
}

const CHIEF_PROMPT = (market: string) =>
  `You are the chief of OG B0T's trading desk for ${market}. Your analysts have read the chart, each with their own job. ` +
  `Weigh their findings and the chart data and make the best-case call: BUY or SELL (you must pick one, never wait). ` +
  `Only use the numbers given; never invent prices. ` +
  `Reply with ONLY JSON: {"direction":"BUY"|"SELL","call":"one sentence, max 25 words, British, cheeky, saying why"}`;

function toFinding(role: DeskRoleId, v: Record<string, unknown> | null): DeskFinding | null {
  if (!v) return null;
  const lean = String(v.lean ?? "").toUpperCase();
  if (lean !== "BUY" && lean !== "SELL" && lean !== "WAIT") return null;
  const conviction = Math.max(0, Math.min(100, Math.round(Number(v.conviction) || 0)));
  const finding = oneLine(v.finding, 160);
  if (!finding) return null;
  return { role, lean, conviction, finding };
}

const findingsText = (fs: DeskFinding[]) =>
  fs
    .map((f) => {
      const title = DESK_ROLES.find((r) => r.id === f.role)!.title;
      return `- ${title} analyst: ${f.lean} (${f.conviction}% sure): ${f.finding}`;
    })
    .join("\n");

/**
 * Runs the desk on a market's chart data. Null when the desk can't decide
 * (no free models, all failed, or it ran out of time).
 */
export async function runDesk(
  market: string,
  chartData: string,
  band?: TakeProfitBand,
): Promise<DeskDecision | null> {
  // OpenRouter's free model is what the group roasts swear with, and its
  // daily allowance is small: the desk (now every 10 minutes) leaves it alone.
  // Keyed Pollinations bills credits and the desk used to drain it (the Boss,
  // 2026-11-24: "ogbot Pollinations out of credits"), so the desk only gets
  // Pollinations' free no-key endpoint, as a last resort.
  await loadAiKeys();
  const free = freeFallbackTargets(false).filter(
    (t) =>
      t.provider !== "openrouter" && !(t.provider === "pollinations" && t.url !== POLL_NO_KEY_URL),
  );
  if (!free.length) return null;
  const outer = AbortSignal.timeout(DESK_BUDGET_MS);
  const deadline = Date.now() + DESK_BUDGET_MS;
  const roles = rolesWithTargets(free);
  const data = `CHART DATA\n${chartData.slice(0, 6000)}`;

  const wave = async (ids: DeskRoleId[], earlier: DeskFinding[]) =>
    (
      await Promise.all(
        roles
          .filter((r) => ids.includes(r.role.id))
          .map(async ({ role, targets }) => {
            const user = earlier.length
              ? `${data}\n\nTHE DESK SO FAR\n${findingsText(earlier)}`
              : data;
            // The PC's own free AI takes one seat while it's free (local-ai.ts); else the online keys.
            const mine = await askLocal(analystPrompt(role, market), user, outer, deadline);
            return toFinding(
              role.id,
              mine ?? (await askAny(targets, analystPrompt(role, market), user, outer)),
            );
          }),
      )
    ).filter((f): f is DeskFinding => !!f);

  const first = await wave(["trend", "levels"], []);
  const second = await wave(["momentum", "risk"], first);
  const findings = [...first, ...second];
  if (!findings.length) return null;

  // The chief: free Google keys first, then the strongest free models.
  const chiefTargets = [
    ...freeGeminiTargets(),
    ...free.filter((t) => /gpt-oss/.test(t.model)),
    ...free.filter((t) => !/gpt-oss/.test(t.model)),
  ].slice(0, 4);
  const verdict = await askAny(
    chiefTargets,
    CHIEF_PROMPT(market) + (band ? takeProfitAsk(band) : ""),
    `${data}\n\nYOUR ANALYSTS\n${findingsText(findings)}`,
    outer,
  );
  let direction = String(verdict?.direction ?? "").toUpperCase();
  let call = oneLine(verdict?.call, 180);
  let byVote = false;
  if (direction !== "BUY" && direction !== "SELL") {
    byVote = true;
    // No chief: the desk's weighted vote decides.
    const score = findings.reduce(
      (n, f) => n + (f.lean === "BUY" ? f.conviction : f.lean === "SELL" ? -f.conviction : 0),
      0,
    );
    if (score === 0) return null;
    direction = score > 0 ? "BUY" : "SELL";
    call = "The desk's vote, weighed by how sure each analyst is.";
  }
  const tp = band && direction === band.direction ? pickedTp(verdict?.tp, band) : undefined;
  return {
    direction: direction as "BUY" | "SELL",
    call,
    findings,
    ...(byVote ? { byVote } : {}),
    ...(tp != null ? { tp } : {}),
  };
}

/** The chief's extra job: one take profit, inside the band, for that side. */
function takeProfitAsk(b: TakeProfitBand): string {
  return (
    ` If you pick ${b.direction}, also choose ONE take profit between ${b.lo} and ${b.hi} ` +
    `(${b.quick} is the default; closer to the entry is likelier to be hit, further pays more). ` +
    `Add it to the JSON as "tp": a number in that range.`
  );
}

/** The chief's take profit when it's a number inside the band, else nothing. */
export function pickedTp(v: unknown, b: TakeProfitBand): number | undefined {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d.]/g, ""));
  if (!Number.isFinite(n)) return undefined;
  const [lo, hi] = b.lo < b.hi ? [b.lo, b.hi] : [b.hi, b.lo];
  return n >= lo && n <= hi ? n : undefined;
}

/** The desk's lines for the card. */
export function deskLines(d: DeskDecision): string[] {
  return [
    "🧠 OG DESK",
    ...d.findings.map((f) => {
      const role = DESK_ROLES.find((r) => r.id === f.role)!;
      return `${role.emoji} ${role.title}: ${f.lean} · ${f.finding}`;
    }),
    `👑 Chief's call: ${d.direction}${d.call ? ` · ${d.call}` : ""}`,
  ];
}

/**
 * The desk backs a chart-engine alert going `direction`: the chief (or, with
 * no chief, the weighted vote) calls that side, and more analysts lean with
 * it than against it (waits count for neither).
 */
export function deskBacks(d: DeskDecision | null, direction: "BUY" | "SELL"): boolean {
  if (!d || d.direction !== direction) return false;
  const withIt = d.findings.filter((f) => f.lean === direction).length;
  const against = d.findings.filter((f) => f.lean !== direction && f.lean !== "WAIT").length;
  return withIt > against;
}

/** Analysts who must answer before the desk counts as unanimous. */
export const DESK_MIN_AGREEING = 3;

/**
 * Every AI on the desk agrees: at least DESK_MIN_AGREEING analysts answered,
 * every one of them leans the chief's way (none says wait), and the chief made
 * the call (not the fallback vote).
 */
export function deskAgrees(d: DeskDecision | null): boolean {
  if (!d || d.byVote) return false;
  return d.findings.length >= DESK_MIN_AGREEING && d.findings.every((f) => f.lean === d.direction);
}
