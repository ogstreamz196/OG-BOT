import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/worker-bots/$id")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const key = process.env["TELEGRAM_CREDENTIAL_KEY"];
        if (!key) return new Response("Not configured", { status: 503 });
        const f = await import("@/lib/telegram-fleet.server");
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
              press.data?.startsWith("eg:") ||
              press.data?.startsWith("mt:") ||
              press.data?.startsWith("ck:") ||
              press.data?.startsWith("ct:") ||
              press.data?.startsWith("rs:")) &&
            press.message
          ) {
            const { error: dup } = await admin
              .from("telegram_worker_updates")
              .insert({ worker_id: bot.id, update_id: update?.update_id as number });
            if (dup) return Response.json({ ok: true });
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
            const res: typeof fallback = press.data.startsWith("ck:me:")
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
        let reply = "";
        // Every bot's private chat carries the always-on "⚡ Generate BTC
        // Signal Now" button; a tap is a Bitcoin scalp, whichever bot it is.
        const { GENERATE_SIGNAL_KEYBOARD, isGenerateSignal, signalRequest } =
          await import("@/lib/telegram-signals");
        const tap = isGenerateSignal(msg.text);
        const ask = tap ? signalRequest("BTC", "5m") : msg.text.slice(0, 2000);
        if (tap && bot.role === "copy") {
          // The Copy Trade bot's tap: the card goes to the signals group (the
          // group's switches decide), and the private chat only gets a short note.
          const { buildTradeSignal } = await import("@/lib/trade-signal-context.server");
          const s = await buildTradeSignal(ask).catch(() => null);
          const text =
            s?.reply || "📉 The charts aren't answering right now. Try again in a minute.";
          const { groupAllows } = await import("@/lib/engine-config");
          const { engineConfig } = await import("@/lib/engine-config.server");
          const cfg = await engineConfig().catch(() => null);
          const { postToSignalsChannel, normaliseChannelId } = await import(
            "@/lib/signal-broadcast.server"
          );
          if (!cfg || !groupAllows(cfg.group, "BTCUSD")) {
            await f.fleetApi(
              bot.id,
              "sendMessage",
              {
                chat_id: msg.chat.id,
                text: "📡 The signals group isn't posting right now, so nothing was sent to it.",
                reply_markup: GENERATE_SIGNAL_KEYBOARD,
              },
              key,
            );
            return Response.json({ ok: true });
          }
          const messageId = await postToSignalsChannel(text);
          await f.fleetApi(
            bot.id,
            "sendMessage",
            {
              chat_id: msg.chat.id,
              text: messageId
                ? "✅ Posted to the signals group."
                : "⚠️ Couldn't post to the signals group just now. Try again in a minute.",
              reply_markup: GENERATE_SIGNAL_KEYBOARD,
            },
            key,
          );
          // Follow the group's post for results only when the group has a numeric chat id.
          const channel = normaliseChannelId(process.env.SIGNALS_CHANNEL_ID);
          if (s?.plan && messageId && channel && /^-?\d+$/.test(channel)) {
            const { recordSignal } = await import("@/lib/trade-signal-tracker.server");
            await recordSignal({
              userId: bot.created_by,
              chatId: Number(channel),
              messageId,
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
        if (tap && bot.role !== "trade") {
          // The assistants: the chart engine's card (no AI), in their own chat.
          const { buildTradeSignal } = await import("@/lib/trade-signal-context.server");
          const s = await buildTradeSignal(ask).catch(() => null);
          const text =
            s?.reply || "📉 The charts aren't answering right now. Try again in a minute.";
          const sent = await f.fleetApi<{ message_id: number }>(
            bot.id,
            "sendMessage",
            { chat_id: msg.chat.id, text, reply_markup: GENERATE_SIGNAL_KEYBOARD },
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
            // The Boss's manual trade card (/trade or ✋ Manual trade).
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
            const { copySettingsReply } = await import("@/lib/copy-settings-bot.server");
            const settings = await copySettingsReply(admin, msg.chat.id, msg.text).catch(
              () => null,
            );
            if (settings) {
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
                    text: "👋 Boss controls ready. Tap ⚙️ Copier settings any time.",
                    reply_markup: bossKeyboard(GENERATE_SIGNAL_TEXT),
                  },
                  key,
                );
              }
              await f.fleetApi(
                bot.id,
                "sendMessage",
                { chat_id: msg.chat.id, text: settings.text, reply_markup: settings.reply_markup },
                key,
              );
              return Response.json({ ok: true });
            }
          }
          // The copy-trade bot: how to copy the Boss's trades, with the link.
          const { copyBotReply } = await import("@/lib/mt5-autotrade.server");
          // The Boss's chat gets the MT5 connection status and button (the Boss's Telegram account only).
          const { isBossChat } = await import("@/lib/copy-settings-bot.server");
          const boss = await isBossChat(admin, msg.chat.id).catch(() => ({ ok: false }));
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
