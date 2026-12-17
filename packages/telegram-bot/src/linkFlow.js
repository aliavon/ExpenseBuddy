const { TOKEN_PATTERN } = require("./config");

function isLinkToken(value) {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

async function resolveStart(token, api, chatId) {
  if (isLinkToken(token)) {
    const result = await api.previewLink(token);
    if (!result.ok || !result.data?.displayName) {
      return { action: "expired" };
    }

    return {
      action: "ask",
      displayName: result.data.displayName,
      token,
    };
  }

  if (!chatId || typeof api.getHome !== "function") {
    return { action: "silent" };
  }

  const home = await api.getHome(chatId);
  if (home.ok) {
    return { action: "home", data: home.data };
  }
  return { action: "silent" };
}

async function resolveCallback({ data, chatId, username }, api) {
  if (typeof data !== "string") {
    return { action: "silent" };
  }

  const match = data.match(/^(y|n):([A-Za-z0-9_-]{20,64})$/);
  if (!match) {
    return { action: "silent" };
  }

  const [, decision, token] = match;
  if (decision === "n") {
    const result = await api.rejectLink(token);
    return { action: "rejected", ok: result.ok };
  }

  const result = await api.confirmLink({ token, chatId, username });
  if (result.ok) {
    return { action: "linked", username: result.data?.username || null };
  }

  return {
    action: "failed",
    message: result.error?.message || "Could not link this Telegram account.",
  };
}

function confirmKeyboard(token) {
  return {
    inline_keyboard: [
      [
        { text: "Yes", callback_data: `y:${token}` },
        { text: "No", callback_data: `n:${token}` },
      ],
    ],
  };
}

function askMessage(displayName) {
  return `Link this Telegram to ${displayName}?`;
}

module.exports = {
  isLinkToken,
  resolveStart,
  resolveCallback,
  confirmKeyboard,
  askMessage,
};
