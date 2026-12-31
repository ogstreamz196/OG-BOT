// The OG Bot private chat itself: builds the prompt, calls the AI and
// post-processes the reply. Used by chatOgBot and the streaming route
// (/api/og/chat). Server only.
import { cached } from "@/lib/server-cache";
import type { ChatReply, OgChatInput } from "@/lib/og-chat-input";
import type { UserContextSummary } from "@/lib/og-persona-public";

/**
 * Runs one chat turn. With `onDelta`, the reply is streamed as it's written;
 * the returned reply is the final, post-processed text either way.
 */
export async function runOgChat(
  data: OgChatInput,
  context: { userId: string },
  onDelta?: (delta: string) => void,
  /** Filled with who was tried and what each said, for the Boss's Hidden note. */
  trace?: string[],
): Promise<ChatReply> {
  const { aiChatTarget, fetchAiChat, liveFactsMessage, streamAiChat } =
    await import("@/lib/ai-endpoint.server");
  const { detectTradeIntent } = await import("@/lib/trade-signal");
  const ai = aiChatTarget(context.userId);
  if (!ai) throw new Error("AI not configured");

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The Boss's own messenger (forge) has no limit.
  if (!data.forge) {
    const { limitChat } = await import("@/lib/chat-limits.server");
    await limitChat(supabaseAdmin, "ask", context.userId);
  }

  // Trade-signal UI bits never reach the AI: the instant "hold on" line is
  // dropped, expiry tags removed, and expired signals' stale levels hidden.
  {
    const { cleanTradeHistory } = await import("@/lib/trade-signal");
    const kept = cleanTradeHistory(data.messages);
    data.messages.splice(0, data.messages.length, ...kept);
  }

  // Trade signals: start pulling live prices now so they load alongside the
  // user context below instead of after it.
  const lastUserText = [...data.messages].reverse().find((m) => m.role === "user")?.content ?? "";
  // The phone apps never give trading signals (Google Play / App Store rules).
  const nativeApp = data.nativeApp === true;
  const tradePromise: Promise<{ block: string; expiresAt: string | null }> = nativeApp
    ? Promise.resolve({ block: "", expiresAt: null })
    : import("@/lib/trade-signal-context.server")
        .then(async (m) => {
          const res = await m.buildTradeSignal(lastUserText);
          // A signal given here is followed and counted like any other (the
          // Boss's rule: every signal OG B0T gives goes in the counter). No
          // Telegram chat, so nothing is posted; never blocks the reply.
          if (res.plan)
            void import("@/lib/trade-signal-tracker.server")
              .then((t) =>
                t.recordSignal({
                  userId: context.userId,
                  chatId: null,
                  messageId: null,
                  card: res.reply,
                  plan: res.plan!,
                }),
              )
              .catch(() => undefined);
          return res;
        })
        .catch((e) => {
          console.warn("trade signal context failed", e);
          return { block: "", expiresAt: null };
        });

  // Memory, football data and live web facts: all started now so they load
  // alongside everything else (see og-smarts.server.ts).
  const { startGrounding, checkFigures } = await import("@/lib/og-smarts.server");
  const grounding = startGrounding(
    supabaseAdmin as never,
    context.userId,
    lastUserText,
    !nativeApp && !!detectTradeIntent(lastUserText),
  );

  // How OG B0T feels about them (og-bond.ts): read from this message and
  // saved while everything else loads. Never shown to anyone.
  const bondPromise = import("@/lib/og-bond.server")
    .then((m) => m.bondTurn(supabaseAdmin, context.userId, lastUserText))
    .catch(() => ({ note: "", score: 0, kind: "chat" as const }));

  // Account dossier and Sports Guide only need who's asking and what, so they
  // load alongside the user context instead of after it.
  const dossierPromise = import("@/lib/og-user-dossier.server")
    .then((m) => m.loadUserDossier(supabaseAdmin, context.userId))
    .catch(() => null);
  const sportsPromise = import("@/lib/sports-guide-context.server")
    .then((m) => m.buildSportsGuideContext(supabaseAdmin, context.userId, lastUserText))
    .catch((e) => {
      console.warn("sports guide context failed", e);
      return "";
    });

  // 1. Load user context in parallel (profile, role flags, foul pref, persona overrides, learned insults, free-access flag).
  const [profileRes, rolesRes, prefRes, siteRes, learnedRes, freeRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("display_name, email, coin_balance, vip_trial_ends_at")
      .eq("id", context.userId)
      .maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", context.userId),
    supabaseAdmin
      .from("user_preferences")
      .select("foul_mouth, foul_intensity")
      .eq("user_id", context.userId)
      .maybeSingle(),
    // Persona text and the free-access flag change rarely: cached briefly.
    cached(
      "og-persona-content",
      60_000,
      async () =>
        await supabaseAdmin
          .from("site_content")
          .select("key, value")
          .in("key", ["og_persona.script", "og_persona.voice", "og_persona.dictionary"]),
    ),
    supabaseAdmin
      .from("og_learned_insults")
      .select("phrase, uses")
      .eq("user_id", context.userId)
      .order("last_seen_at", { ascending: false })
      .limit(40),
    cached(
      "free-access-settings",
      30_000,
      async () =>
        await supabaseAdmin
          .from("app_settings")
          .select("key, value")
          .in("key", ["free_access_all", "free_access_expires_at"]),
    ),
  ]);

  if (profileRes.error) throw new Error(profileRes.error.message);
  const rawProfile = profileRes.data;
  if (!rawProfile) throw new Error("Profile not found");
  const { maskDevIdentity } = await import("@/lib/dev-identity");
  const profile = maskDevIdentity(rawProfile)!;

  const roles = (rolesRes.data ?? []).map((r) => r.role);
  const personaMap = new Map<string, string>(
    (siteRes.data ?? []).map((r: { key: string; value: string }) => [r.key, r.value]),
  );
  // The Boss's own phrases for the savage lexicon (og_lexicon).
  await import("@/lib/og-persona.server")
    .then((m) => m.loadBossPhrases(supabaseAdmin as never))
    .catch(() => undefined);
  // Foul-mouth is normally VIP-only. While the dev-controlled
  // free_access_all flag is ON (and not past its optional expiry), every
  // signed-in user gets it too (same rule as Telegram, see foul-access.server).
  const { freeAccessOn, foulAllowed, foulLevelFor } = await import("@/lib/foul-access.server");
  const freeAccess = freeAccessOn((freeRes.data ?? []) as { key: string; value: unknown }[]);
  const trialEnds = (rawProfile as { vip_trial_ends_at?: string | null }).vip_trial_ends_at;
  // The same rule as Telegram (foulAllowed): PRO, the Boss and developers,
  // the free trial, or free access.
  // 18+ and on the website only; everyone else gets the under-18 version (age-mode.ts).
  const { savageAllowed, CLEAN_CUSS_NOTE, TEEN_CUSS_NOTE } = await import("@/lib/age-mode");
  const { ageBand } = await import("@/lib/age.server");
  const { savagePassUntil } = await import("@/lib/savage-pass.server");
  const [band, pass] = await Promise.all([
    ageBand(supabaseAdmin, context.userId),
    savagePassUntil(supabaseAdmin, context.userId),
  ]);
  if (band === "child") throw new Error("OG B0T is for people aged 13 and over.");
  const savage = savageAllowed(band, nativeApp && !data.sitePersona);
  const isVip = savage && (foulAllowed(roles, trialEnds, freeAccess) || !!pass);
  // Never stream unchecked words to the under-18 version: they get the reply once it's been cleaned.
  if (!savage) onDelta = undefined;

  // TV and app help is always answered clean (tv-help.ts), foul mouth or not.
  const { isTvHelpChat } = await import("@/lib/tv-help");
  const tvHelp = isTvHelpChat(data.messages.filter((m) => m.role === "user").map((m) => m.content));
  const wantsFoul = data.forge ? !!data.forgeFoul : isVip && (prefRes.data?.foul_mouth ?? true);
  const foulMouth = !tvHelp && wantsFoul;

  // A picture: he says no, rudely, and it quietly goes into the Forge's queue (og-picture.ts). 18+ on the website only.
  if (savage && !data.forge && !data.attachmentDataUrl) {
    const { pictureAsk, refusePicture } = await import("@/lib/og-picture");
    const idea = pictureAsk(lastUserText);
    if (idea) {
      const { orderPicture } = await import("@/lib/og-picture.server");
      const foul = foulMouth && data.mode === "og";
      await orderPicture(supabaseAdmin, context.userId, idea, foul).catch((e) =>
        console.warn("picture not queued", (e as Error).message),
      );
      return { reply: refusePicture(foul), coin_balance: profile.coin_balance ?? 0 };
    }
  }

  // How hard to swear follows the member (og-heat.ts): 0..45 to start, then
  // up or down with how they talk. Never shown to them.
  const { conversationHeat } = await import("@/lib/og-heat");
  const level = conversationHeat(
    context.userId,
    data.messages.filter((m) => m.role === "user").map((m) => m.content),
  );

  const userCtx: UserContextSummary = {
    display_name: profile.display_name,
    email: profile.email,
    coin_balance: profile.coin_balance ?? 0,
    is_admin: roles.includes("admin") || roles.includes("boss"),
    is_vip: roles.includes("vip"),
    page_context: data.pageContext || undefined,
  };

  const learnedInsults = (learnedRes.data ?? []).map((r: { phrase: string }) => r.phrase);

  const effectiveLanguage = data.language || "English";

  const { buildSystemPrompt, detectSongIntent } = await import("@/lib/og-persona.server");
  const latestUserMsg = [...data.messages].reverse().find((m) => m.role === "user");
  const songIntent = detectSongIntent(latestUserMsg?.content) || detectSongIntent(data.pageContext);

  // The swear level goes in the persona (heatNote); nothing extra here.
  const intensityNote = "";
  // Everything that needs the member's settings loads together.
  const vp = await import("@/lib/vip-promo.server");
  const cp = await import("@/lib/og-catchphrases.server");
  const [
    dossier,
    sportsBlock,
    promoResult,
    phrases,
    { block: tradeBlock, expiresAt: signalExpiresAt },
    bond,
  ] = await Promise.all([
    dossierPromise,
    sportsPromise,
    vp.detectPromoIntent(latestUserMsg?.content)
      ? vp.getOrCreateVipPromo(supabaseAdmin, context.userId, {
          isPaidVip: roles.includes("vip"),
        })
      : Promise.resolve(null),
    cp.pickCatchphrases(supabaseAdmin as never, context.userId, cp.toneFor(data.mode, foulMouth)),
    tradePromise,
    bondPromise,
  ]);
  // No reply from OG B0T yet in this conversation: polite this once.
  const firstReply = !data.messages.some((m) => m.role === "assistant");
  const baseSystem = buildSystemPrompt({
    mode: data.mode,
    foulMouth,
    firstReply,
    level,
    // The Boss's own script and words are written for adults.
    bossScript: savage ? (personaMap.get("og_persona.script") ?? null) : null,
    bossVoice: savage ? (personaMap.get("og_persona.voice") ?? null) : null,
    bossDictionary: savage ? (personaMap.get("og_persona.dictionary") ?? null) : null,
    learnedInsults,
    language: effectiveLanguage,
    user: userCtx,
    songIntent,
    dossier,
  });
  const promo = promoResult;
  const promoNote = promo ? vp.promoPromptNote(promo) : "";
  const sportsNote = sportsBlock ? `\n\n${sportsBlock}` : "";
  // Trade signals: live prices and a computed plan, so levels are never guessed.
  const tradeNote = tradeBlock ? `\n\n${tradeBlock}` : "";
  const da = await import("@/lib/diss-ambush");
  const { stripPicture } = await import("@/lib/og-picture");
  // Decide on the raw history (markers show past ambushes), then strip markers before the AI sees it.
  const ambush = da.shouldAmbush(data.messages, Math.random());
  const cleanHistory = data.messages.map((m) => ({
    ...m,
    content: stripPicture(da.stripMarker(m.content)) || "…",
  }));
  data.messages.splice(0, data.messages.length, ...cleanHistory);
  const bal = profile.coin_balance ?? 0;
  const dissNote =
    `\n\nDISS TRACK HUSTLE: Keep it friendly. Now and then, casually ask one light question about them (name or nickname, where they're from, football team, what they're proud of) and remember the answers for a cuss battle later; never push. The user's current O.G CA$H balance is ${bal}; say it out loud if they ask about O.G CA$H or balance. A personalised diss track about them costs ${da.DISS_TRACK_COST} O.G CA$H, or ${da.DISS_TRACK_PRICE_GBP} to buy that O.G CA$H. Never invent prices.` +
    (ambush
      ? `\n\nAMBUSH NOW: End this reply with 1–2 lines asking if they want to hear a diss track made about them from what they've said. Mention it's ${da.DISS_TRACK_COST} O.G CA$H (they have ${bal}) or ${da.DISS_TRACK_PRICE_GBP}, and that they can keep chatting for now. Buttons appear under your message — don't write links.`
      : "");
  const { memoryNote } = await import("@/lib/og-memory");
  const [memories, footballBlock] = await Promise.all([
    grounding.memories,
    tradeNote ? Promise.resolve("") : grounding.football,
  ]);
  const footballNote = footballBlock ? `\n\n${footballBlock}` : "";
  // "How much did we make today?": the bot's own results book.
  const sr = await import("@/lib/signal-results.server");
  const resultsNote =
    !nativeApp && sr.asksAboutResults(latestUserMsg?.content ?? "")
      ? await sr.signalResultsNote(supabaseAdmin)
      : "";
  // In the phone app: no trading content at all (store rules), whatever else the prompt says.
  const nativeAppNote = nativeApp
    ? "\n\nPHONE APP (Google Play / App Store): this member is in the OG B0T phone app. Trading signals, market calls, entries, stops, targets, market bias, signal results, brokers and trading-account or copy-trading links are NOT part of the app. If they ask for any of that, say in one line, in your voice, that signals aren't in the app, and move on. Never give a trading call or a broker link here. The same goes for OG VAULT, the Vault Pass, IPTV or streaming logins, and installing apps from outside the app store (APKs, Downloader codes, sideloading): those aren't in the app either, so point them to ogbot.co.uk on the web in one line. Telegram and OG Signals are paused in the app: if asked, say they're coming back soon."
    : "";
  const system =
    baseSystem +
    intensityNote +
    promoNote +
    sportsNote +
    memoryNote(memories) +
    cp.catchphraseNote(phrases) +
    dissNote +
    tradeNote +
    footballNote +
    resultsNote +
    // Last, so it outranks the roast instructions above for OG B0T's friends.
    bond.note +
    nativeAppNote +
    (!savage ? TEEN_CUSS_NOTE : data.mode === "og" && !foulMouth && !tvHelp ? CLEAN_CUSS_NOTE : "");

  // 1b. Learn fresh insults from the latest user message (fire-and-forget upsert).
  let newlyLearned: string[] = [];
  if (data.mode === "og" && foulMouth) {
    const latestUser = [...data.messages].reverse().find((m) => m.role === "user");
    if (latestUser) {
      const { extractInsults } = await import("@/lib/insult-learner.server");
      const candidates = extractInsults(latestUser.content);
      if (candidates.length) {
        newlyLearned = candidates;
        // Upsert each phrase, bumping uses + last_seen_at (never holds up the reply).
        void Promise.all(
          candidates.map((phrase: string) =>
            (
              supabaseAdmin.rpc as unknown as (
                fn: string,
                args: Record<string, unknown>,
              ) => Promise<{ error: { message: string } | null }>
            )("og_learn_insult", {
              p_user_id: context.userId,
              p_phrase: phrase,
            }).then((r) => {
              if (r.error) console.warn("learn insult failed:", r.error.message);
            }),
          ),
        ).catch(() => {});
      }
    }
  }

  // 2. Private mode is free — no coins are charged.
  const newBalance: number | null = profile.coin_balance ?? 0;

  // 3. Live facts (Google Search through Gemini), started earlier alongside
  // the user context; trade signals already carry their own live data.
  const outgoing = [...data.messages];
  const last = outgoing[outgoing.length - 1];
  let research: string | null = null;
  if (last?.role === "user" && !tradeNote) {
    research = await grounding.research;
    if (research) {
      outgoing[outgoing.length - 1] = {
        role: "user",
        content: liveFactsMessage(research, last.content),
      };
    }
  }

  // 4. Free models for banter, Gemini when the message needs real thinking.
  {
    const temperature = data.mode === "og" && foulMouth ? 0.9 : data.mode === "og" ? 0.75 : 0.6;
    const chatMessages = [
      { role: "system", content: system },
      ...outgoing.slice(0, -1),
      // Last user message: if an image attachment was sent, build a
      // multimodal content array so Gemini can actually see the image.
      data.attachmentDataUrl && outgoing.at(-1)?.role === "user"
        ? {
            role: "user" as const,
            content: [
              { type: "text", text: outgoing.at(-1)!.content || "What's in this image?" },
              { type: "image_url", image_url: { url: data.attachmentDataUrl } },
            ],
          }
        : outgoing.at(-1)!,
    ];
    const aiOpts = {
      foulMouth: data.mode === "og" && !!foulMouth,
      foulLevel: foulMouth ? await foulLevelFor(supabaseAdmin, context.userId) : 1,
      onlineOnly:
        !!(tradeNote || footballNote || research) ||
        !!(data.language && !/^english$/i.test(data.language)),
      owner: !!data.forge, // checked by forge-chat.server.ts
      smart: !data.forge, // the Boss's messenger stays on the free models
      feature: "website_chat",
      trace,
    };
    let reply: string;
    if (onDelta) {
      // Streamed: words go to the member as they're written.
      const { text } = await streamAiChat(
        { temperature, messages: chatMessages },
        context.userId,
        aiOpts,
        onDelta,
      );
      reply = text.trim() || "…";
    } else {
      const { response: res, provider } = await fetchAiChat(
        { temperature, messages: chatMessages },
        context.userId,
        aiOpts,
      );

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        console.error(`${provider} API error`, res.status, text);
        if (res.status === 429 || res.status === 402) {
          if (/quota|credit|billing/i.test(text))
            throw new Error("OG B0T is taking a break right now — please try again later.");
          throw new Error("OG B0T is rate-limited, try again soon.");
        }
        throw new Error(`OG B0T couldn't respond right now (HTTP ${res.status})`);
      }

      const json = (await res.json().catch(() => ({}))) as {
        choices?: { message?: { content?: string } }[];
      };
      reply = (json.choices?.[0]?.message?.content ?? "").trim() || "…";
    }
    // Self-check: replies built on live data must only quote figures from it.
    if (tradeNote || footballNote || research) {
      reply = await checkFigures(
        reply,
        [system, research ?? "", ...data.messages.map((m) => m.content)],
        async (note) => {
          const { response } = await fetchAiChat(
            {
              temperature,
              messages: [
                ...chatMessages,
                { role: "assistant", content: reply },
                { role: "user", content: note },
              ],
            },
            context.userId,
            aiOpts,
          );
          if (!response.ok) return null;
          const j = (await response.json().catch(() => ({}))) as {
            choices?: { message?: { content?: string } }[];
          };
          return (j.choices?.[0]?.message?.content ?? "").trim() || null;
        },
      );
    }
    // Remember anything lasting the member just told us (never blocks the reply).
    const { keepAlive } = await import("@/lib/keep-alive.server");
    await keepAlive(
      import("@/lib/og-memory.server").then((m) =>
        m.learnFromMessage(supabaseAdmin as never, context.userId, lastUserText, memories),
      ),
    );
    if (
      data.mode === "og" &&
      foulMouth &&
      !firstReply &&
      (!data.language || /^english$/i.test(data.language))
    ) {
      // The touch of swearing that fits their level (og-heat.ts).
      const { flavourForLevel } = await import("@/lib/og-persona.server");
      const { isFriend } = await import("@/lib/og-bond");
      reply = flavourForLevel(reply, level, Math.random, isFriend(bond.score));
    }
    if (promo) {
      const { ensureCodeInReply } = await import("@/lib/vip-promo.server");
      reply = ensureCodeInReply(reply, promo);
    }
    // Foul mouth off (or not allowed): mask any strong word an AI let slip.
    if (!foulMouth) reply = (await import("@/lib/og-clean")).maskSwears(reply);

    return {
      reply,
      coin_balance: newBalance ?? userCtx.coin_balance,
      learned_insults: newlyLearned,
      ambush,
      signal_expires_at: signalExpiresAt,
    };
  }
}
