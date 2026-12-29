const { Bot } = require("grammy");
const { resolveStart, resolveCallback, confirmKeyboard, askMessage } = require("./linkFlow");
const { formatHome } = require("./format");
const { homeKeyboard } = require("./keyboards");
const { createSessionStore } = require("./sessionStore");
const { loadHome, handleCallback, handleText } = require("./conversation");
const { privateChatOnly } = require("./privateChatOnly");

function createBot({ token, api, sessions = createSessionStore() }) {
  const bot = new Bot(token);
  const inFlight = new Set();

  bot.use(privateChatOnly());

  async function replyScreen(ctx, screen, { edit = false } = {}) {
    if (!screen) {
      return;
    }
    if (edit && ctx.callbackQuery) {
      try {
        await ctx.editMessageText(screen.text, {
          reply_markup: screen.reply_markup,
        });
        return;
      } catch (error) {
        // Fall back to a new message if the previous one cannot be edited.
      }
    }
    await ctx.reply(screen.text, { reply_markup: screen.reply_markup });
  }

  bot.command("start", async (ctx) => {
    try {
      const decision = await resolveStart(ctx.match, api, ctx.from?.id);
      if (decision.action === "silent") {
        return;
      }
      if (decision.action === "expired") {
        await ctx.reply("This link is invalid or expired. Request a new one in the app.");
        return;
      }
      if (decision.action === "home") {
        sessions.clear(ctx.from.id);
        await ctx.reply(formatHome(decision.data), { reply_markup: homeKeyboard() });
        return;
      }
      await ctx.reply(askMessage(decision.displayName), {
        reply_markup: confirmKeyboard(decision.token),
      });
    } catch (error) {
      console.error("Telegram start handler failed:", error.message);
    }
  });

  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery?.data;
    const lockKey = `${ctx.from?.id || "anon"}:${data || ""}`;

    if (inFlight.has(lockKey)) {
      await ctx.answerCallbackQuery();
      return;
    }
    inFlight.add(lockKey);

    try {
      const linkDecision = await resolveCallback(
        {
          data,
          chatId: ctx.from?.id,
          username: ctx.from?.username || null,
        },
        api
      );

      if (linkDecision.action === "linked") {
        await ctx.answerCallbackQuery({ text: "Linked" });
        const home = await loadHome(api, ctx.from.id);
        if (home) {
          await ctx.editMessageText(home.text, { reply_markup: home.reply_markup });
        } else {
          await ctx.editMessageText("Telegram is now linked.", {
            reply_markup: { inline_keyboard: [] },
          });
        }
        return;
      }

      if (linkDecision.action === "rejected") {
        await ctx.answerCallbackQuery({ text: "Cancelled" });
        await ctx.editMessageText("Linking cancelled.", {
          reply_markup: { inline_keyboard: [] },
        });
        return;
      }

      if (linkDecision.action === "failed") {
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(linkDecision.message, {
          reply_markup: { inline_keyboard: [] },
        });
        return;
      }

      const screen = await handleCallback(data, {
        api,
        sessions,
        chatId: ctx.from.id,
      });
      await ctx.answerCallbackQuery();
      if (screen) {
        await replyScreen(ctx, screen, { edit: true });
      }
    } catch (error) {
      console.error("Telegram callback handler failed:", error.message);
      try {
        await ctx.answerCallbackQuery();
      } catch (answerError) {
        console.error("Failed to answer callback query:", answerError.message);
      }
    } finally {
      inFlight.delete(lockKey);
    }
  });

  bot.on("message:text", async (ctx) => {
    try {
      if (ctx.message?.text?.startsWith("/")) {
        return;
      }
      const screen = await handleText(ctx.message.text, {
        api,
        sessions,
        chatId: ctx.from.id,
      });
      if (screen) {
        await ctx.reply(screen.text, { reply_markup: screen.reply_markup });
      }
    } catch (error) {
      console.error("Telegram text handler failed:", error.message);
    }
  });

  bot.catch((error) => {
    console.error("Telegram bot error:", error.message || error);
  });

  return bot;
}

module.exports = { createBot };
