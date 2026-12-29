const REFUSAL = "This bot works only in a private chat. Open a chat with me directly.";
const COOLDOWN_MS = 60 * 1000;
const MAX_REMEMBERED_CHATS = 500;

// Summaries and purchases are family finances: a group would show them to everyone in it.
// A group that keeps talking is refused once per cooldown, not once per message; a pressed
// button is always answered, because Telegram shows a spinner until it is.
function privateChatOnly({ cooldownMs = COOLDOWN_MS, now = Date.now } = {}) {
  const refusedAt = new Map();

  function shouldReply(chatId) {
    const current = now();
    if (refusedAt.size > MAX_REMEMBERED_CHATS) {
      for (const [id, at] of refusedAt) {
        if (current - at >= cooldownMs) {
          refusedAt.delete(id);
        }
      }
    }
    const last = refusedAt.get(chatId);
    if (last !== undefined && current - last < cooldownMs) {
      return false;
    }
    refusedAt.set(chatId, current);
    return true;
  }

  return async (ctx, next) => {
    if (ctx.chat?.type === "private") {
      return next();
    }
    if (!ctx.chat) {
      return undefined;
    }
    try {
      if (ctx.callbackQuery) {
        await ctx.answerCallbackQuery({ text: REFUSAL, show_alert: true });
      } else if (shouldReply(ctx.chat.id)) {
        await ctx.reply(REFUSAL);
      }
    } catch (error) {
      console.error("Telegram refusal failed:", error.message);
    }
    return undefined;
  };
}

module.exports = { privateChatOnly, REFUSAL };
