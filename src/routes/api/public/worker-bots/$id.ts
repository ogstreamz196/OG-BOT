import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/worker-bots/$id")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
        if (!key) return new Response("Not configured", { status: 503 });
        const fleet = await import("@/lib/telegram-fleet.server");
        let f: typeof fleet = fleet;
        if (
          !f.equalSecret(
            request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "",
            f.fleetSecret(params.id, key),
          )
        )
          return new Response("Unauthorized", { status: 401 });
        const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
        const { data: bot } = await admin
          .from("telegram_worker_bots")
          .select(`${f.FLEET_COLUMNS},created_by`)
          .eq("id", params.id)
          .eq("enabled", true)
          .maybeSingle();
        if (!bot) return Response.json({ ok: true });
        const update = (await request.json().catch(() => null)) as {
          update_id?: number;
          message?: {
            message_id: number;
            text?: string;
            chat: { id: number; type: string };
            from?: { is_bot?: boolean; first_name?: string };
            reply_to_message?: { from?: { id?: number } };
            message_thread_id?: number;
          };
          callback_query?: {
            id: string;
            from: { id: number };
            data?: string;
            message?: { message_id: number; chat: { id: number; type: string } };
          };
          my_chat_member?: {
            chat: { id: number; type: string };
            new_chat_member?: { status?: string };
          };
        } | null;
        if (!Number.isSafeInteger(update?.update_id))
          return new Response("Invalid update", { status: 400 });
        // A tap on the copy bot's settings card (Boss only): edit the card in place.
        const press = update?.callback_query;
        if (press) {
          if (
            bot.role === "copy" &&
            (press.data?.startsWith("cs:") ||
              press.data?.startsWith("es:") ||
              press.data?.startsWith("ef:") ||
              press.data?.startsWith("eg:") ||
              press.data?.startsWith("mt:") ||
              press.data?.startsWith("ck:") ||
              press.data?.startsWith("ct:") ||
              press.data?.startsWith("rs:") ||
              press.data?.startsWith("pc:") ||
              press.data?.startsWith("mc:")) &&
            press.message
          ) {
            const { error: dup } = await admin
              .from("telegram_worker_updates")
              .insert({ worker_id: bot.id, update_id: update?.update_id as number });
            if (dup) return Response.json({ ok: true });
            // "pc:" is the Boss's /pc card: the OG SIGNAL ENGINE on his PC.
            if (press.data.startsWith("pc:")) {
              const { pcTap } = await import("@/lib/pc-engine-bot.server");
              const out = await pcTap(admin, press.from.id, press.data).catch(() => ({
                toast: "⚠️ Something went wrong. Try again.",
                panel: null,
              }));
              await f.fleetApi(
                bot.id,
                "answerCallbackQuery",
                { callback_query_id: press.id, text: out.toast.slice(0, 190) },
                key,
              );
              if (out.panel)
                await f.fleetApi(
                  bot.id,
                  "editMessageText",
                  {
                    chat_id: press.message.chat.id,
                    message_id: press.message.message_id,
                    text: out.panel.text,
                    reply_markup: out.panel.reply_markup,
                  },
                  key,
                );
              return Response.json({ ok: true });
            }
            // "rs:" is the signals group's purge & reset card (Boss only). "Yes"
            // queues the purge; the next watch run does it and edits this card.
            if (press.data.startsWith("rs:")) {
              const msgRef = {
                chat_id: press.message.chat.id,
                message_id: press.message.message_id,
              };
              const { resetTap } = await import("@/lib/purge-bot.server");
              const out = await resetTap(admin, press.from.id, press.data, {
                botId: bot.id,
                chatId: msgRef.chat_id,
                messageId: msgRef.message_id,
              }).catch(() => ({ toast: "⚠️ Something went wrong. Try again.", panel: null }));
              await f.fleetApi(
                bot.id,
                "answerCallbackQuery",
                { callback_query_id: press.id, text: out.toast.slice(0, 190) },
                key,
              );
              if (out.panel)
                await f.fleetApi(
                  bot.id,
                  "editMessageText",
                  { ...msgRef, text: out.panel.text, reply_markup: out.panel.reply_markup },
                  key,
                );
              // "Yes": run the queued purge now (a few seconds); the watch run
              // is the backup if this request is cut off.
              if (press.data.startsWith("rs:go:")) {
                const { runQueuedPurge } = await import("@/lib/purge-bot.server");
                await runQueuedPurge(admin).catch(() => undefined);
              }
              return Response.json({ ok: true });
            }
            const fallback: {
              toast: string;
              panel: { text: string; reply_markup: unknown } | null;
              extra?: string;
            } = { toast: "⚠️ Something went wrong. Try again.", panel: null };
            // "mt:" is the manual trade card; "ck:" the copier users cards;
            // "cs:"/"es:"/"eg:" the settings card (eg: the signals group switchboard).
            // "ck:me:" is a user's own copier card (anyone with access, not only the Boss).
            const res: typeof fallback = press.data.startsWith("mc:")
              ? await (await import("@/lib/member-copy.server"))
                  .memberCopyTap(admin, press.from.id, press.data)
                  .catch(() => fallback)
              : press.data.startsWith("ck:me:")
                ? await (await import("@/lib/copier-keys.server"))
                    .myCopierTap(admin, press.from.id, press.data)
                    .catch(() => fallback)
                : press.data.startsWith("ck:")
                  ? await (await import("@/lib/copier-keys.server"))
                      .copierKeysTap(admin, press.from.id, press.data)
                      .catch(() => fallback)
                  : press.data.startsWith("ct:")
                    ? await (await import("@/lib/close-trades.server"))
                        .closeTradesTap(admin, press.from.id, press.data)
                        .catch(() => fallback)
                    : press.data.startsWith("mt:")
                      ? await (
                          await import("@/lib/manual-trade.server")
                        )
                          .manualTradeTap(admin, press.from.id, press.data, {
                            botId: bot.id,
                            chatId: press.message.chat.id,
                            // A member's trade card goes in their own chat.
                            post: async (text: string) => {
                              const sent = await f.fleetApi<{ message_id: number }>(
                                bot.id,
                                "sendMessage",
                                { chat_id: press.message!.chat.id, text },
                                key,
                              );
                              return sent.ok && sent.result ? sent.result.message_id : null;
                            },
                          })
                          .catch(() => fallback)
                      : await (await import("@/lib/copy-settings-bot.server"))
                          .copySettingsTap(admin, press.from.id, press.data)
                          .catch(() => fallback);
            await f.fleetApi(
              bot.id,
              "answerCallbackQuery",
              { callback_query_id: press.id, text: res.toast.slice(0, 190) },
              key,
            );
            if (res.panel)
              await f.fleetApi(
                bot.id,
                "editMessageText",
                {
                  chat_id: press.message.chat.id,
                  message_id: press.message.message_id,
                  text: res.panel.text,
                  reply_markup: res.panel.reply_markup,
                },
                key,
              );
            // The Boss's main card (cs:/es:/eg:) is the one kept up to date (copy-card-live.server.ts).
            const { isBossChat } = await import("@/lib/copy-settings-bot.server");
            if (
              res.panel &&
              /^(cs|es|ef|eg):/.test(press.data) &&
              (await isBossChat(admin, press.from.id).catch(() => ({ ok: false }))).ok
            )
              await (
                await import("@/lib/copy-card-live.server")
              ).rememberCopyCard(admin, {
                bot: bot.id,
                chat: press.message.chat.id,
                msg: press.message.message_id,
              });
            // A new user key is shown once, in its own message.
            if (res.extra)
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: press.message.chat.id, text: res.extra },
                key,
              );
          } else {
            await f.fleetApi(bot.id, "answerCallbackQuery", { callback_query_id: press.id }, key);
          }
          return Response.json({ ok: true });
        }
        const joined = update?.my_chat_member;
        if (joined && joined.chat.type !== "private") {
          const { managedGroup, WORKER_REFUSAL } = await import("@/lib/telegram-worker.server");
          if (
            ["member", "administrator"].includes(joined.new_chat_member?.status ?? "") &&
            !(await managedGroup(admin, joined.chat.id))?.og_bot_present
          ) {
            await f.fleetApi(
              bot.id,
              "sendMessage",
              { chat_id: joined.chat.id, text: WORKER_REFUSAL },
              key,
            );
            await f.fleetApi(bot.id, "leaveChat", { chat_id: joined.chat.id }, key);
          }
          return Response.json({ ok: true });
        }
        const msg = update?.message;
        if (!msg?.text || msg.from?.is_bot) return Response.json({ ok: true });
        const group = msg.chat.type !== "private";
        if (group && !(await f.fleetAllowed(bot.id, msg.chat.id)))
          return Response.json({ ok: true });
        // In groups only the Gaffer dispatches tasks, preventing duplicate replies.
        if (group) return Response.json({ ok: true });
        const { error: claim } = await admin
          .from("telegram_worker_updates")
          .insert({ worker_id: bot.id, update_id: update?.update_id as number });
        if (claim) return Response.json({ ok: true });
        // The copy bot's chat: a new option clears the tap and the cards before it (the Boss, 2026-12-01).
        if (bot.role === "copy") {
          const ws = await import("@/lib/worker-screens.server");
          await ws.clearScreens(admin, fleet.fleetApi, bot.id, msg.chat.id, msg.message_id, key);
          f = {
            ...fleet,
            fleetApi: ws.tidySend(
              admin,
              fleet.fleetApi,
              bot.id,
              msg.chat.id,
            ) as typeof fleet.fleetApi,
          };
        }
        let reply = "";
        // Every bot's private chat carries the always-on "⚡ Generate Signal Now"
        // button; a tap scouts every market and sends the strongest, whichever bot it is.
        const { GENERATE_SIGNAL_KEYBOARD, isGenerateSignal } =
          await import("@/lib/telegram-signals");
        const tap = isGenerateSignal(msg.text);
        // The ⚡ button scouts every market and sends the strongest (the Boss, 2026-12-01).
        const ask = tap
          ? await (await import("@/lib/trade-signal-context.server")).bestMarketAsk("5m")
          : msg.text.slice(0, 2000);
        if (tap && bot.role !== "trade") {
          // The copy bot and assistants: the chart engine's card (no AI).
          const { buildTradeSignal } = await import("@/lib/trade-signal-context.server");
          const s = await buildTradeSignal(ask).catch(() => null);
          const text =
            s?.reply || "📉 The charts aren't answering right now. Try again in a minute.";
          const sent = await f.fleetApi<{ message_id: number }>(
            bot.id,
            "sendMessage",
            // The copy bot keeps the Boss's own bottom keyboard (and the card is cleared on the next tap).
            {
              chat_id: msg.chat.id,
              text,
              ...(bot.role === "copy" ? {} : { reply_markup: GENERATE_SIGNAL_KEYBOARD }),
            },
            key,
          );
          if (s?.plan && sent.ok && sent.result) {
            const { recordSignal } = await import("@/lib/trade-signal-tracker.server");
            await recordSignal({
              userId: bot.created_by,
              chatId: msg.chat.id,
              messageId: sent.result.message_id,
              card: text,
              plan: {
                ...s.plan,
                feeds: {
                  ...s.plan.feeds,
                  requester: { id: msg.chat.id, name: msg.from?.first_name || "you" },
                },
              },
              senderWorker: bot.id,
            });
          }
          return Response.json({ ok: true });
        }
        if (bot.role === "trade") {
          const { deskSignal, cardToSend, plainForTelegram } =
            await import("@/lib/trade-signal-context.server");
          // No clean setup: the market-bias call instead of "no signal".
          const signal = cardToSend(await deskSignal(ask));
          reply = signal.reply
            ? plainForTelegram(signal.reply)
            : await f.assistantReply(bot, msg.text.slice(0, 2000));
          const sent = await f.fleetApi<{ message_id: number }>(
            bot.id,
            "sendMessage",
            { chat_id: msg.chat.id, text: reply, reply_markup: GENERATE_SIGNAL_KEYBOARD },
            key,
          );
          if (signal.plan && sent.ok && sent.result) {
            const { recordSignal } = await import("@/lib/trade-signal-tracker.server");
            await recordSignal({
              userId: bot.created_by,
              chatId: msg.chat.id,
              messageId: sent.result.message_id,
              card: reply,
              plan: {
                ...signal.plan,
                feeds: {
                  ...signal.plan.feeds,
                  requester: { id: msg.chat.id, name: msg.from?.first_name || "you" },
                },
              },
              senderWorker: bot.id,
            });
          }
        } else if (bot.role === "copy") {
          // The Boss's copier settings (/settings, /pause, /lot …), Boss only.
          if (!group) {
            // Copy trading on the member's own MT5 account (/copy or 📈 Copy trading; the Boss, 2026-12-01).
            const mc = await import("@/lib/member-copy.server");
            // A member's status card, sent and pinned so it stays at the top of the chat and updates itself.
            const sendStatusCard = async (card: { text: string; reply_markup: unknown }) => {
              const sent = await f.fleetApi<{ message_id: number }>(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: card.text, reply_markup: card.reply_markup },
                key,
              );
              if (!sent.ok || !sent.result) return;
              await f.fleetApi(
                bot.id,
                "pinChatMessage",
                {
                  chat_id: msg.chat.id,
                  message_id: sent.result.message_id,
                  disable_notification: true,
                },
                key,
              );
              const { rememberStatusMessage } = await import("@/lib/copier-keys.server");
              await rememberStatusMessage(
                admin,
                msg.chat.id,
                sent.result.message_id,
                (method, body) => f.fleetApi(bot.id, method, body, key) as never,
              ).catch(() => undefined);
            };
            if (mc.isCopyCommand(msg.text)) {
              // Members on the free PC bot get their bot's status (connected or not) and settings.
              const { pcCopierCard } = await import("@/lib/copier-keys.server");
              const pc = await pcCopierCard(admin, msg.chat.id).catch(() => null);
              if (pc) {
                await sendStatusCard(pc);
                return Response.json({ ok: true });
              }
              const panel = await mc.memberCopyPanel(admin, msg.chat.id).catch(() => null);
              if (panel) {
                await f.fleetApi(
                  bot.id,
                  "sendMessage",
                  { chat_id: msg.chat.id, text: panel.text, reply_markup: panel.reply_markup },
                  key,
                );
                return Response.json({ ok: true });
              }
            }
            // A user's own copier card (/mycopier): access, running, pause.
            const { myCopierReply } = await import("@/lib/copier-keys.server");
            const mine = await myCopierReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (mine) {
              // /start: the members' keyboard first (📟 My copier, ✋ Manual trade).
              if (mine.keyboard)
                await f.fleetApi(
                  bot.id,
                  "sendMessage",
                  {
                    chat_id: msg.chat.id,
                    text: "👋 Your OG SIGNAL BOT controls are ready.",
                    reply_markup: mine.keyboard,
                  },
                  key,
                );
              if (mine.pin) await sendStatusCard(mine);
              else
                await f.fleetApi(
                  bot.id,
                  "sendMessage",
                  { chat_id: msg.chat.id, text: mine.text, reply_markup: mine.reply_markup },
                  key,
                );
              return Response.json({ ok: true });
            }
            // The Boss's copier users (/users, 👥 Copier users, /adduser Name 30).
            const { copierKeysReply } = await import("@/lib/copier-keys.server");
            const users = await copierKeysReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (users) {
              for (const m of users)
                await f.fleetApi(
                  bot.id,
                  "sendMessage",
                  {
                    chat_id: msg.chat.id,
                    text: m.text,
                    ...(m.reply_markup ? { reply_markup: m.reply_markup } : {}),
                  },
                  key,
                );
              return Response.json({ ok: true });
            }
            // The Boss's close card (💰 Close trades or /close).
            const { closeTradesReply } = await import("@/lib/close-trades.server");
            const closing = await closeTradesReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (closing) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: closing.text, reply_markup: closing.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
            // The Boss's /pc card: the OG SIGNAL ENGINE on his PC.
            const { pcReply } = await import("@/lib/pc-engine-bot.server");
            const pc = await pcReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (pc) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: pc.text, reply_markup: pc.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
            // The signals group's purge & reset card (/reset, /purge or 🧹 Purge & reset).
            const { resetReply } = await import("@/lib/purge-bot.server");
            const reset = await resetReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (reset) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: reset.text, reply_markup: reset.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
            // The Boss's BTC test trade (🧪 BTC test trade on the bottom keyboard).
            const { testTradeReply } = await import("@/lib/copy-settings-bot.server");
            const test = await testTradeReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (test) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: test.text, reply_markup: test.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
            // The Boss's manual trade card (/trade, or ✋ Manual trade on an older keyboard).
            const { manualTradeReply } = await import("@/lib/manual-trade.server");
            const manual = await manualTradeReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (manual) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: manual.text, reply_markup: manual.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
            const { copySettingsReply, tradingRights } =
              await import("@/lib/copy-settings-bot.server");
            const settings = await copySettingsReply(admin, msg.chat.id, msg.text).catch(
              () => null,
            );
            if (settings) {
              const { boss: isBoss } = await tradingRights(admin, msg.chat.id);
              // On /start, the Boss's keyboard first (⚙️ Copier settings
              // beside the ⚡ signal button), then the settings card.
              if (/^\/start/i.test(msg.text.trim())) {
                const { bossKeyboard } = await import("@/lib/copy-settings-bot.server");
                const { GENERATE_SIGNAL_TEXT } = await import("@/lib/telegram-signals");
                await f.fleetApi(
                  bot.id,
                  "sendMessage",
                  {
                    chat_id: msg.chat.id,
                    text: `👋 ${isBoss ? "Boss" : "Trading"} controls ready. Tap ⚙️ Copier settings any time.`,
                    reply_markup: bossKeyboard(GENERATE_SIGNAL_TEXT, isBoss),
                  },
                  key,
                );
              }
              const sent = await f.fleetApi<{ message_id: number }>(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: settings.text, reply_markup: settings.reply_markup },
                key,
              );
              // The newest card is kept up to date by itself (copy-card-live.server.ts).
              const msgId = (sent as { result?: { message_id?: number } }).result?.message_id;
              if (isBoss && sent.ok && msgId)
                await (
                  await import("@/lib/copy-card-live.server")
                ).rememberCopyCard(admin, {
                  bot: bot.id,
                  chat: msg.chat.id,
                  msg: msgId,
                });
              return Response.json({ ok: true });
            }
          }
          // The copy-trade bot: how to copy the Boss's trades, with the link.
          const { copyBotReply } = await import("@/lib/mt5-autotrade.server");
          // The Boss's chat gets the MT5 connection status and button (the Boss's Telegram account only).
          const { isBossChat } = await import("@/lib/copy-settings-bot.server");
          const boss = await isBossChat(admin, msg.chat.id).catch(() => ({ ok: false }));
          // Members (the Boss, 2026-12-01: "simplify menu for non dev users"): anything they send
          // gets the copy card with both ways (cloud and free PC), and /start the one-button keyboard.
          if (!group) {
            // The member options (site version, results, app alerts, unlink): same for the Boss.
            const { memberOptionReply } = await import("@/lib/copier-keys");
            const option = memberOptionReply(msg.text);
            if (option) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: option.text, reply_markup: option.reply_markup },
                key,
              );
              return Response.json({ ok: true, option: true });
            }
            // The member control buttons straight off the keyboard (▶️ Start copy, ⏸ Stop copy, 📏 Lot size).
            const { memberControlReply } = await import("@/lib/copier-keys.server");
            const ctrl = await memberControlReply(admin, msg.chat.id, msg.text).catch(() => null);
            if (ctrl) {
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: ctrl.text, reply_markup: ctrl.reply_markup },
                key,
              );
              return Response.json({ ok: true, control: true });
            }
          }
          if (!boss.ok && !group) {
            const mc = await import("@/lib/member-copy.server");
            // Members on the free PC bot see their bot's status instead of the setup card.
            const { pcCopierCard } = await import("@/lib/copier-keys.server");
            const pc = /^\/start/i.test(msg.text.trim())
              ? null
              : await pcCopierCard(admin, msg.chat.id).catch(() => null);
            const panel = pc ?? (await mc.memberCopyPanel(admin, msg.chat.id).catch(() => null));
            if (panel) {
              if (/^\/start/i.test(msg.text.trim())) {
                const { COPY_ONLY_KEYBOARD } = await import("@/lib/copier-keys");
                await f.fleetApi(
                  bot.id,
                  "sendMessage",
                  {
                    chat_id: msg.chat.id,
                    text: "👋 I copy OG B0T's trades onto your own MT5. Tap 📈 Copy trading any time.",
                    reply_markup: COPY_ONLY_KEYBOARD,
                  },
                  key,
                );
              }
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: panel.text, reply_markup: panel.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
          }
          const copy = await copyBotReply(admin, { boss: boss.ok });
          await f.fleetApi(
            bot.id,
            "sendMessage",
            {
              chat_id: msg.chat.id,
              text: copy.text,
              // The copy link's button when there is one (a message has one
              // set of buttons); else the always-on signal button.
              reply_markup: copy.buttons.length
                ? { inline_keyboard: [copy.buttons] }
                : GENERATE_SIGNAL_KEYBOARD,
            },
            key,
          );
        } else {
          reply = await f.assistantReply(bot, msg.text.slice(0, 2000));
          await f.fleetApi(
            bot.id,
            "sendMessage",
            { chat_id: msg.chat.id, text: reply, reply_markup: GENERATE_SIGNAL_KEYBOARD },
            key,
          );
        }
        return Response.json({ ok: true });
      },
    },
  },
});
