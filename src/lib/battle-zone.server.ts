// Battle Zone's server side (rules: battle-zone-rules.ts, tables: supabase/hub/15_battle_zone.sql). Only this file
// touches the zone_ tables: browsers can't. Every way in goes through `playerFor`, which checks the account itself.
import {
  CHECK_PROMPT,
  FACTS_PROMPT,
  ZONE_HIDE_AFTER,
  ZONE_LINE_MAX,
  ZONE_MAX_FACTS,
  ZONE_REASONS,
  ZONE_RULES_VERSION,
  ZONE_STOP_TEXT,
  cleanZoneName,
  factAllowed,
  houseLine,
  offerTrack,
  quickCheck,
  readVerdict,
  zonePrompt,
  type ZoneStop,
} from "./battle-zone-rules";
import { parseMemoryUpdate, shouldExtract } from "./og-memory";

const DAY = 86_400_000;
const ROOM_DAYS = 7;
const ROOM_LINES = 80;
const FOREVER = "9999-12-31T00:00:00Z";

export type ZoneLine = {
  id: string;
  userId: string | null;
  role: "user" | "bot";
  name: string;
  content: string;
  at: string;
  mine: boolean;
};
export type ZoneFact = { id: string; fact: string };
export type ZoneMe = { name: string; targetOk: boolean; facts: ZoneFact[] };
export type ZoneState =
  /** The tables aren't in yet. */
  | { state: "closed" }
  | { state: "adults" }
  | { state: "join" }
  | { state: "suspended"; until: string | null }
  | { state: "open"; me: ZoneMe; lines: ZoneLine[] };

type Who = { userId: string; anonymous: boolean };
type Player = {
  user_id: string;
  name: string;
  rules_version: string;
  target_ok: boolean;
  suspended_until: string | null;
};

/** Asks an AI; null when none answers. Swapped out in tests. */
export type ZoneAi = (
  system: string,
  user: string,
  feature: "zone_check" | "zone_reply" | "zone_facts",
) => Promise<string | null>;

// The feature names must never contain "battle", and foulMouth stays off: that's what turns the swearing models on
// (localFoulRun, ai-endpoint.server.ts). Free AIs only, the house rule for cuss battles.
const askAi: ZoneAi = async (system, user, feature) => {
  try {
    const { fetchAiChat } = await import("./ai-endpoint.server");
    const { isProviderNotice } = await import("./ai-notice");
    const { response } = await fetchAiChat(
      {
        temperature: feature === "zone_reply" ? 0.95 : 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      },
      feature,
      { feature, foulMouth: false, freeOnly: true },
    );
    if (!response.ok) return null;
    const json = (await response.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[];
    } | null;
    const text = (json?.choices?.[0]?.message?.content ?? "").trim();
    return !text || isProviderNotice(text) ? null : text;
  } catch {
    return null;
  }
};

const missing = (e: { code?: string } | null | undefined) =>
  !!e && ["PGRST205", "42P01"].includes(e.code ?? "");
const must = <T extends { error: { code?: string; message?: string } | null }>(r: T): T => {
  if (r.error) {
    console.error("battle zone:", r.error.code, r.error.message);
    throw new Error("Battle Zone hit a problem. Try again.");
  }
  return r;
};

/** Where this person stands: their age and account come from the server, never from the page. */
async function standing(
  admin: any,
  who: Who,
): Promise<
  | { state: Exclude<ZoneState["state"], "open">; until?: string | null }
  | { state: "open"; player: Player }
> {
  // A guest session is not an account: no posting, no reading.
  const { ageBand } = await import("./age.server");
  if (who.anonymous || (await ageBand(admin, who.userId)) !== "adult") return { state: "adults" };
  const r = await admin
    .from("zone_players")
    .select("user_id, name, rules_version, target_ok, suspended_until")
    .eq("user_id", who.userId)
    .maybeSingle();
  if (missing(r.error)) return { state: "closed" };
  const player = must(r).data as Player | null;
  const until = player?.suspended_until;
  if (until && Date.parse(until) > Date.now())
    return { state: "suspended", until: until.startsWith("9999") ? null : until };
  if (!player || player.rules_version !== ZONE_RULES_VERSION) return { state: "join" };
  return { state: "open", player };
}

async function playerFor(admin: any, who: Who): Promise<Player> {
  const s = await standing(admin, who);
  if (s.state === "open") return s.player;
  throw new Error(
    {
      closed: "Battle Zone isn't open yet.",
      adults: "Battle Zone is for signed-in members aged 18 and over.",
      suspended: "You can't post in Battle Zone at the moment.",
      join: "Agree to the Battle Zone rules first.",
    }[s.state],
  );
}

async function factsOf(admin: any, userId: string): Promise<ZoneFact[]> {
  const { data } = must(
    await admin
      .from("zone_facts")
      .select("id, fact")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(ZONE_MAX_FACTS),
  );
  return (data ?? []) as ZoneFact[];
}

/** Everyone this player blocked, and everyone who blocked them. */
async function blockedWith(admin: any, userId: string): Promise<Set<string>> {
  const [mine, theirs] = await Promise.all([
    admin.from("community_blocks").select("blocked_id").eq("blocker_id", userId),
    admin.from("community_blocks").select("blocker_id").eq("blocked_id", userId),
  ]);
  return new Set([
    ...must(mine).data.map((r: any) => r.blocked_id),
    ...must(theirs).data.map((r: any) => r.blocker_id),
  ]);
}

export async function zoneState(admin: any, who: Who): Promise<ZoneState> {
  const s = await standing(admin, who);
  if (s.state === "suspended") return { state: "suspended", until: s.until ?? null };
  if (s.state !== "open") return { state: s.state };
  const [facts, blocked, room, reported] = await Promise.all([
    factsOf(admin, who.userId),
    blockedWith(admin, who.userId),
    admin
      .from("zone_lines")
      .select("id, user_id, for_user, role, name, content, created_at")
      .is("hidden_at", null)
      .is("removed_at", null)
      .gte("created_at", new Date(Date.now() - ROOM_DAYS * DAY).toISOString())
      .order("created_at", { ascending: false })
      .limit(ROOM_LINES),
    admin.from("zone_reports").select("line_id").eq("reporter_id", who.userId),
  ]);
  const gone = new Set((must(reported).data as { line_id: string | null }[]).map((r) => r.line_id));
  const lines = (must(room).data as any[])
    .filter((l) => !gone.has(l.id) && !blocked.has(l.user_id) && !blocked.has(l.for_user))
    .reverse()
    .map((l) => toLine(l, who.userId));
  return {
    state: "open",
    me: { name: s.player.name, targetOk: s.player.target_ok, facts },
    lines,
  };
}

const toLine = (l: any, me: string): ZoneLine => ({
  id: l.id,
  userId: l.user_id,
  role: l.role,
  name: l.name,
  content: l.content,
  at: l.created_at,
  mine: l.user_id === me,
});

/** Agree to the rules, say what to call them, and whether OG B0T may cuss them. Also changes the last two later. */
export async function joinZone(
  admin: any,
  who: Who,
  input: { name: unknown; agreed: unknown; targetOk: unknown },
  ai: ZoneAi = askAi,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const s = await standing(admin, who);
  if (s.state !== "open" && s.state !== "join") await playerFor(admin, who);
  if (input.agreed !== true)
    return { ok: false, message: "Tick the box to agree to the rules first." };
  const name = cleanZoneName(input.name);
  if (!name)
    return { ok: false, message: "Pick another name: 2 to 20 letters, and keep it clean." };
  const stop = await checkText(`My name is ${name}.`, { from: "player" }, [], ai);
  if (stop)
    return {
      ok: false,
      message:
        stop === "unsure"
          ? "We couldn't check that name just now. Try again in a minute."
          : "Pick another name, and keep it clean.",
    };
  const now = new Date().toISOString();
  must(
    await admin.from("zone_players").upsert({
      user_id: who.userId,
      name,
      rules_version: ZONE_RULES_VERSION,
      ...(s.state === "join" ? { accepted_at: now } : {}),
      target_ok: input.targetOk === true,
      updated_at: now,
    }),
  );
  return { ok: true };
}

/** null = it may show. Certain things are stopped without an AI; everything else needs an AI's clear yes. */
export async function checkText(
  text: string,
  about: { from: "player" } | { from: "bot"; mayTease: boolean; player: string },
  others: readonly string[],
  ai: ZoneAi = askAi,
): Promise<ZoneStop | null> {
  const quick = quickCheck(text, others);
  // Samaritans' number is the one number OG B0T may give out.
  if (
    quick &&
    !(
      quick === "private" &&
      about.from === "bot" &&
      !quickCheck(text.replace(/116 ?123/g, ""), others)
    )
  )
    return quick;
  const answer = await ai(
    CHECK_PROMPT,
    JSON.stringify(
      about.from === "bot"
        ? { from: "bot", may_tease: about.mayTease, player: about.player, message: text }
        : { from: "player", message: text },
    ),
    "zone_check",
  );
  return answer === null ? "unsure" : readVerdict(answer);
}

/** The other people in the room lately, so nobody aims at them by name. */
async function otherNames(admin: any, userId: string, own: string): Promise<string[]> {
  const { data } = must(
    await admin
      .from("zone_lines")
      .select("user_id, name")
      .eq("role", "user")
      .neq("user_id", userId)
      .gte("created_at", new Date(Date.now() - DAY).toISOString())
      .order("created_at", { ascending: false })
      .limit(300),
  );
  const names = new Set((data as { name: string }[]).map((r) => r.name));
  return [...names].filter((n) => n.toLowerCase() !== own.toLowerCase());
}

export type PostResult =
  | { ok: false; why: ZoneStop; message: string }
  | { ok: true; line: ZoneLine; reply: ZoneLine; offerTrack: boolean };

/** One line and OG B0T's answer. Nothing is saved, so nobody sees it, until it has passed the check. */
export async function postLine(
  admin: any,
  who: Who,
  content: string,
  ai: ZoneAi = askAi,
): Promise<PostResult> {
  const text = content.replace(/\s+/g, " ").trim();
  if (!text) throw new Error("Type something first.");
  if (text.length > ZONE_LINE_MAX) throw new Error(`Keep it under ${ZONE_LINE_MAX} characters.`);
  const player = await playerFor(admin, who);
  await (await import("./chat-limits.server")).limitChat(admin, "zone", who.userId);

  const others = await otherNames(admin, who.userId, player.name);
  const stop = await checkText(text, { from: "player" }, others, ai);
  if (stop) return { ok: false, why: stop, message: ZONE_STOP_TEXT[stop] };

  const line = must(
    await admin
      .from("zone_lines")
      .insert({ user_id: who.userId, role: "user", name: player.name, content: text })
      .select("id, user_id, role, name, content, created_at")
      .single(),
  ).data;

  const facts = await factsOf(admin, who.userId);
  const [answer] = await Promise.all([
    writeReply(admin, who.userId, player, facts, text, others, ai),
    learn(admin, who.userId, facts, text, ai).catch((e) =>
      console.warn("battle zone facts failed", (e as Error).message),
    ),
  ]);
  const reply = must(
    await admin
      .from("zone_lines")
      .insert({ user_id: null, for_user: who.userId, role: "bot", name: "OG B0T", content: answer })
      .select("id, user_id, role, name, content, created_at")
      .single(),
  ).data;

  const [{ count }, known] = await Promise.all([
    admin.from("zone_lines").select("id", { count: "exact", head: true }).eq("user_id", who.userId),
    factsOf(admin, who.userId),
  ]);
  return {
    ok: true,
    line: toLine(line, who.userId),
    reply: toLine(reply, who.userId),
    offerTrack: offerTrack(count ?? 0, known.length),
  };
}

/** OG B0T's answer, checked like a player's. When it doesn't pass, or no AI answers, a line written by hand. */
async function writeReply(
  admin: any,
  userId: string,
  player: Player,
  facts: ZoneFact[],
  text: string,
  others: string[],
  ai: ZoneAi,
): Promise<string> {
  // Only this player's own back-and-forth: he never hears about anyone else, so he can't bring them up.
  const { data } = must(
    await admin
      .from("zone_lines")
      .select("role, content")
      .or(`user_id.eq.${userId},for_user.eq.${userId}`)
      .is("removed_at", null)
      .order("created_at", { ascending: false })
      .limit(9),
  );
  const recent = (data as { role: string; content: string }[])
    .reverse()
    .slice(0, -1)
    .map((l) => `${l.role === "bot" ? "You" : player.name}: ${l.content}`)
    .join("\n");
  const raw = await ai(
    zonePrompt(
      player.name,
      player.target_ok,
      facts.map((f) => f.fact),
    ),
    `${recent ? `Earlier:\n${recent}\n\n` : ""}${player.name} just said: ${text}`,
    "zone_reply",
  );
  const reply = (raw ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (reply && reply.length <= 500) {
    const stop = await checkText(
      reply,
      { from: "bot", mayTease: player.target_ok, player: player.name },
      others,
      ai,
    );
    if (!stop) return reply;
  }
  return houseLine(player.name, player.target_ok);
}

async function learn(admin: any, userId: string, facts: ZoneFact[], text: string, ai: ZoneAi) {
  if (facts.length >= ZONE_MAX_FACTS || !shouldExtract(text)) return;
  const raw = await ai(
    FACTS_PROMPT,
    JSON.stringify({ known: facts.map((f) => f.fact), message: text }),
    "zone_facts",
  );
  if (!raw) return;
  const fresh = parseMemoryUpdate(
    raw,
    facts.map((f) => f.fact),
  )
    .remember.filter(factAllowed)
    .slice(0, ZONE_MAX_FACTS - facts.length);
  // One by one: a note he already has (the unique index) mustn't lose the others.
  for (const fact of fresh) {
    const { error } = await admin.from("zone_facts").insert({ user_id: userId, fact });
    if (error && error.code !== "23505") throw new Error(error.message);
  }
}

/** One note, or everything OG B0T knows about them. */
export async function forgetFacts(admin: any, who: Who, id: string | null): Promise<void> {
  const mine = admin.from("zone_facts").delete().eq("user_id", who.userId);
  must(await (id ? mine.eq("id", id) : mine));
}

/** What the create form is filled in with: only ever the player's own name and notes. */
export async function trackAbout(admin: any, who: Who): Promise<{ name: string; facts: string[] }> {
  const player = await playerFor(admin, who);
  return { name: player.name, facts: (await factsOf(admin, who.userId)).map((f) => f.fact) };
}

/**
 * The words going into a Battle Zone track, checked before anything is made or paid for. The name has to be the
 * player's own: nobody can order a song about someone else here.
 */
export async function checkTrack(
  admin: any,
  who: Who,
  track: { subjectName: string; words: string },
  ai: ZoneAi = askAi,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const player = await playerFor(admin, who);
  await (await import("./chat-limits.server")).limitChat(admin, "zone", who.userId);
  if (track.subjectName.trim().toLowerCase() !== player.name.toLowerCase())
    return { ok: false, message: "Tracks here are only ever about you." };
  const words = track.words.trim();
  if (!words) return { ok: true };
  const others = await otherNames(admin, who.userId, player.name);
  // It's about them, by them, and a bot will sing it: so it's judged as a tease they asked for.
  const stop = await checkText(
    words,
    { from: "bot", mayTease: true, player: player.name },
    others,
    ai,
  );
  if (!stop) return { ok: true };
  return {
    ok: false,
    message:
      stop === "unsure"
        ? "We couldn't check your track just now, so nothing was made or charged. Try again in a minute."
        : stop === "person"
          ? "Keep it about you: take everyone else out, then try again."
          : "Something in there breaks the rules. Change it, then try again.",
  };
}

/** Report a line, or the player behind it. It goes from the reporter's screen at once and into the staff queue. */
export async function reportLine(
  admin: any,
  who: Who,
  input: { lineId: string; about: "line" | "player"; reason: string },
): Promise<void> {
  await playerFor(admin, who);
  const reason = (ZONE_REASONS as readonly string[]).includes(input.reason)
    ? input.reason
    : "Something else";
  const line = must(
    await admin
      .from("zone_lines")
      .select("id, user_id, name, content")
      .eq("id", input.lineId)
      .maybeSingle(),
  ).data;
  if (!line) throw new Error("That message has already gone.");
  const fresh = must(
    await admin
      .from("zone_reports")
      .upsert(
        {
          line_id: line.id,
          reporter_id: who.userId,
          reported_user_id: line.user_id,
          about: line.user_id ? input.about : "line",
          reason,
          line_text: line.content,
          line_name: line.name,
        },
        { onConflict: "line_id,reporter_id,about", ignoreDuplicates: true },
      )
      .select("id"),
  ).data as { id: string }[];
  if (!fresh.length) return;
  const { data } = must(
    await admin
      .from("zone_reports")
      .select("reporter_id")
      .eq("line_id", line.id)
      .eq("status", "open"),
  );
  if (
    new Set((data as { reporter_id: string }[]).map((r) => r.reporter_id)).size >= ZONE_HIDE_AFTER
  )
    must(
      await admin
        .from("zone_lines")
        .update({ hidden_at: new Date().toISOString() })
        .eq("id", line.id)
        .is("hidden_at", null),
    );
  await tellStaff(admin, fresh[0]!.id, `New Battle Zone report: ${reason}.`);
}

async function tellStaff(admin: any, reportId: string, text: string): Promise<void> {
  const { tellStaffNow } = await import("./report-alert.server");
  if (
    !(await tellStaffNow(
      admin,
      `🚩 <b>${text}</b>\nOpen Boss → Battle Zone reports and deal with it within 24 hours.`,
    ))
  )
    return; // stays untold, so the hourly reminder tries again
  await admin.from("zone_reports").update({ told_at: new Date().toISOString() }).eq("id", reportId);
}

/** Hourly: chases reports nobody was told about, and ones still waiting after 12 hours. */
export async function chaseZoneReports(admin: any): Promise<number> {
  const old = new Date(Date.now() - DAY / 2).toISOString();
  const r = await admin
    .from("zone_reports")
    .select("id")
    .eq("status", "open")
    .or(`told_at.is.null,told_at.lt.${old}`)
    .order("created_at")
    .limit(50);
  if (missing(r.error)) return 0;
  const waiting = must(r).data as { id: string }[];
  if (!waiting.length) return 0;
  const { tellStaffNow } = await import("./report-alert.server");
  const told = await tellStaffNow(
    admin,
    `🚩 <b>Battle Zone reports waiting: ${waiting.length}</b>\nOpen Boss → Battle Zone reports. Each one needs an answer within 24 hours.`,
  );
  if (told)
    must(
      await admin
        .from("zone_reports")
        .update({ told_at: new Date().toISOString() })
        .in(
          "id",
          waiting.map((w) => w.id),
        ),
    );
  return waiting.length;
}

export type ZoneReport = {
  id: string;
  about: "line" | "player";
  reason: string;
  text: string;
  name: string;
  status: string;
  at: string;
  handledAt: string | null;
  /** False for one of OG B0T's own lines: there's nobody to suspend. */
  hasPlayer: boolean;
  showing: boolean;
};

async function staffOnly(admin: any, userId: string): Promise<void> {
  const { data, error } = await admin.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error("Couldn't check your account. Try again.");
  if (!(data ?? []).some((r: { role: string }) => ["admin", "boss", "dev"].includes(r.role)))
    throw new Error("Forbidden");
}

/** The queue: what's waiting, oldest first, then what was dealt with lately. */
export async function zoneReports(admin: any, userId: string): Promise<ZoneReport[] | null> {
  await staffOnly(admin, userId);
  const cols =
    "id, about, reason, line_text, line_name, status, created_at, handled_at, reported_user_id, zone_lines(hidden_at, removed_at)";
  const [open, done] = await Promise.all([
    admin.from("zone_reports").select(cols).eq("status", "open").order("created_at").limit(100),
    admin
      .from("zone_reports")
      .select(cols)
      .neq("status", "open")
      .order("handled_at", { ascending: false })
      .limit(30),
  ]);
  if (missing(open.error)) return null;
  return [...must(open).data, ...must(done).data].map((r: any) => ({
    id: r.id,
    about: r.about,
    reason: r.reason,
    text: r.line_text,
    name: r.line_name,
    status: r.status,
    at: r.created_at,
    handledAt: r.handled_at,
    hasPlayer: !!r.reported_user_id,
    showing: !!r.zone_lines && !r.zone_lines.hidden_at && !r.zone_lines.removed_at,
  }));
}

export type ZoneAction = "keep" | "remove" | "suspend" | "ban";

/** Staff's answer. It closes every open report on the same line. */
export async function answerReport(
  admin: any,
  userId: string,
  reportId: string,
  action: ZoneAction,
): Promise<void> {
  await staffOnly(admin, userId);
  const report = must(
    await admin
      .from("zone_reports")
      .select("id, line_id, reported_user_id, reason")
      .eq("id", reportId)
      .maybeSingle(),
  ).data;
  if (!report) throw new Error("That report has gone.");
  const now = new Date().toISOString();
  if ((action === "suspend" || action === "ban") && !report.reported_user_id)
    throw new Error("OG B0T wrote that one: remove the line instead.");
  if (report.line_id)
    must(
      await admin
        .from("zone_lines")
        .update(action === "keep" ? { hidden_at: null } : { removed_at: now })
        .eq("id", report.line_id),
    );
  if (action === "suspend" || action === "ban") {
    must(
      await admin
        .from("zone_players")
        .update({
          suspended_until:
            action === "ban" ? FOREVER : new Date(Date.now() + 7 * DAY).toISOString(),
          suspend_reason: report.reason,
          updated_at: now,
        })
        .eq("user_id", report.reported_user_id),
    );
    if (action === "ban")
      must(
        await admin
          .from("zone_lines")
          .update({ removed_at: now })
          .or(`user_id.eq.${report.reported_user_id},for_user.eq.${report.reported_user_id}`)
          .is("removed_at", null),
      );
  }
  const status = { keep: "kept", remove: "removed", suspend: "suspended", ban: "banned" }[action];
  const close = admin
    .from("zone_reports")
    .update({ status, handled_by: userId, handled_at: now })
    .eq("status", "open");
  must(await (report.line_id ? close.eq("line_id", report.line_id) : close.eq("id", report.id)));
}

/** Players they've blocked, by name, so they can undo it. */
export async function zoneBlocks(admin: any, who: Who): Promise<{ id: string; name: string }[]> {
  const ids = must(
    await admin.from("community_blocks").select("blocked_id").eq("blocker_id", who.userId),
  ).data.map((r: { blocked_id: string }) => r.blocked_id);
  if (!ids.length) return [];
  const { data } = must(
    await admin.from("zone_players").select("user_id, name").in("user_id", ids),
  );
  return (data as { user_id: string; name: string }[]).map((p) => ({
    id: p.user_id,
    name: p.name,
  }));
}

export async function setZoneBlock(
  admin: any,
  who: Who,
  other: string,
  on: boolean,
): Promise<void> {
  if (other === who.userId) throw new Error("You can't block yourself.");
  const t = admin.from("community_blocks");
  must(
    await (on
      ? t.upsert({ blocker_id: who.userId, blocked_id: other })
      : t.delete().eq("blocker_id", who.userId).eq("blocked_id", other)),
  );
}
