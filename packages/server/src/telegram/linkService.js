const crypto = require("crypto");
const { User } = require("../database/schemas");
const { getRedisClient } = require("../auth/redisClient");
const ERROR_CODES = require("../constants/errorCodes");
const logger = require("../logger");
const { TelegramLinkError } = require("./errors");
const {
  TOKEN_BYTES,
  TOKEN_PATTERN,
  CHAT_ID_PATTERN,
  TELEGRAM_USERNAME_PATTERN,
  getLinkTtlSeconds,
  isTelegramLinkingConfigured,
  buildDeepLink,
  tokenKey,
  userLinkKey,
} = require("./constants");

function assertLinkingConfigured() {
  if (!isTelegramLinkingConfigured()) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_NOT_CONFIGURED,
      "Telegram linking is not configured",
      { httpStatus: 503 }
    );
  }
}

function assertTokenFormat(token) {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_INVALID,
      "Invalid or expired Telegram link",
      { httpStatus: 404 }
    );
  }
}

function normalizeChatId(chatId) {
  const value =
    typeof chatId === "number" && Number.isInteger(chatId)
      ? String(chatId)
      : String(chatId || "").trim();
  if (!CHAT_ID_PATTERN.test(value)) {
    throw new TelegramLinkError(
      ERROR_CODES.VALIDATION_ERROR,
      "Invalid Telegram chat id",
      { httpStatus: 400 }
    );
  }
  return value;
}

function normalizeUsername(username) {
  if (username == null || username === "") {
    return null;
  }
  const value = String(username).trim().replace(/^@/, "");
  if (!value) {
    return null;
  }
  if (!TELEGRAM_USERNAME_PATTERN.test(value)) {
    return null;
  }
  return value;
}

function displayNameFor(user) {
  const firstName =
    typeof user.firstName === "string" ? user.firstName.trim() : "";
  return firstName || "пользователю";
}

function generateToken() {
  return crypto.randomBytes(TOKEN_BYTES).toString("base64url");
}

function toPublicAccount(user) {
  const isLinked = Boolean(user.telegramChatId);
  return {
    isLinked,
    username: isLinked ? user.telegramUsername || null : null,
    linkedAt: isLinked && user.telegramLinkedAt ? user.telegramLinkedAt : null,
  };
}

async function getRedis() {
  try {
    return getRedisClient();
  } catch (error) {
    logger.error({ err: error }, "Redis is unavailable for Telegram linking");
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_FAILED,
      "Telegram linking is temporarily unavailable",
      { httpStatus: 503 }
    );
  }
}

async function getPendingPayload(token) {
  assertTokenFormat(token);
  const client = await getRedis();
  const [raw, ttl] = await Promise.all([
    client.get(tokenKey(token)),
    client.ttl(tokenKey(token)),
  ]);

  if (!raw || ttl === -2) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_INVALID,
      "Invalid or expired Telegram link",
      { httpStatus: 404 }
    );
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (error) {
    logger.error({ err: error }, "Corrupt Telegram link payload");
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_INVALID,
      "Invalid or expired Telegram link",
      { httpStatus: 404 }
    );
  }

  if (!payload || !payload.userId || typeof payload.displayName !== "string") {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_INVALID,
      "Invalid or expired Telegram link",
      { httpStatus: 404 }
    );
  }

  const expiresAt =
    ttl > 0
      ? new Date(Date.now() + ttl * 1000).toISOString()
      : payload.expiresAt || null;

  return { ...payload, expiresAt };
}

async function consumePendingLink(token, userId) {
  const client = await getRedis();
  const userKey = userLinkKey(userId);
  const currentToken = await client.get(userKey);
  const deletions = [client.del(tokenKey(token))];
  if (currentToken === token) {
    deletions.push(client.del(userKey));
  }
  await Promise.all(deletions);
}

async function createLinkRequest(authUser) {
  assertLinkingConfigured();

  const user = await User.findById(authUser._id);
  if (!user || !user.isActive) {
    throw new TelegramLinkError(
      ERROR_CODES.USER_NOT_FOUND,
      "User not found or deactivated",
      { httpStatus: 404 }
    );
  }

  if (user.telegramChatId) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_ALREADY_LINKED,
      "Telegram is already linked. Unlink it first to connect a different account.",
      { httpStatus: 409 }
    );
  }

  const ttlSeconds = getLinkTtlSeconds();
  const token = generateToken();
  const deepLink = buildDeepLink(token);
  if (!deepLink) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_NOT_CONFIGURED,
      "Telegram linking is not configured",
      { httpStatus: 503 }
    );
  }

  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const payload = JSON.stringify({
    userId: user._id.toString(),
    displayName: displayNameFor(user),
    createdAt: new Date().toISOString(),
    expiresAt,
  });

  const client = await getRedis();
  const userKey = userLinkKey(user._id.toString());

  try {
    await client.set(tokenKey(token), payload, { EX: ttlSeconds });
    const previousToken = await client.set(userKey, token, {
      EX: ttlSeconds,
      GET: true,
    });
    if (previousToken && previousToken !== token) {
      await client.del(tokenKey(previousToken));
    }
  } catch (error) {
    logger.error({ err: error }, "Failed to store Telegram link token");
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_FAILED,
      "Telegram linking is temporarily unavailable",
      { httpStatus: 503 }
    );
  }

  return { deepLink, expiresAt };
}

async function cancelLinkRequest(authUser) {
  const userId = authUser._id.toString();
  const client = await getRedis();
  const userKey = userLinkKey(userId);
  const token = await client.get(userKey);
  if (!token) {
    return true;
  }
  await consumePendingLink(token, userId);
  return true;
}

async function previewLink(token) {
  const payload = await getPendingPayload(token);
  return {
    displayName: payload.displayName,
    expiresAt: payload.expiresAt,
  };
}

async function linkTelegramAccount({ userId, chatId, username }) {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new TelegramLinkError(
      ERROR_CODES.USER_NOT_FOUND,
      "User not found or deactivated",
      { httpStatus: 404, consumeToken: true }
    );
  }

  if (user.telegramChatId && user.telegramChatId !== chatId) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_ALREADY_LINKED,
      "Telegram is already linked to a different account",
      { httpStatus: 409, consumeToken: true }
    );
  }

  if (user.telegramChatId === chatId) {
    if (username && username !== user.telegramUsername) {
      user.telegramUsername = username;
      await user.save();
    }
    return user;
  }

  const taken = await User.findOne({
    telegramChatId: chatId,
    _id: { $ne: user._id },
  }).select("_id");

  if (taken) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_CHAT_ALREADY_LINKED,
      "This Telegram account is already linked to another user",
      { httpStatus: 409, consumeToken: true }
    );
  }

  try {
    const updated = await User.findOneAndUpdate(
      {
        _id: user._id,
        isActive: true,
        $or: [{ telegramChatId: { $exists: false } }, { telegramChatId: null }],
      },
      {
        $set: {
          telegramChatId: chatId,
          telegramUsername: username,
          telegramLinkedAt: new Date(),
        },
      },
      { new: true }
    );

    if (updated) {
      return updated;
    }
  } catch (error) {
    if (error && error.code === 11000) {
      throw new TelegramLinkError(
        ERROR_CODES.TELEGRAM_CHAT_ALREADY_LINKED,
        "This Telegram account is already linked to another user",
        { httpStatus: 409, consumeToken: true }
      );
    }
    throw error;
  }

  const latest = await User.findById(user._id);
  if (latest?.telegramChatId === chatId) {
    return latest;
  }

  throw new TelegramLinkError(
    ERROR_CODES.TELEGRAM_LINK_CONFLICT,
    "Telegram link could not be completed. Request a new link.",
    { httpStatus: 409, consumeToken: true }
  );
}

async function confirmLink({ token, chatId, username }) {
  const normalizedChatId = normalizeChatId(chatId);
  const normalizedUsername = normalizeUsername(username);
  const payload = await getPendingPayload(token);

  try {
    const user = await linkTelegramAccount({
      userId: payload.userId,
      chatId: normalizedChatId,
      username: normalizedUsername,
    });
    await consumePendingLink(token, payload.userId);
    return {
      linked: true,
      username: user.telegramUsername || null,
    };
  } catch (error) {
    if (error instanceof TelegramLinkError && error.consumeToken) {
      await consumePendingLink(token, payload.userId).catch((consumeError) => {
        logger.error(
          { err: consumeError },
          "Failed to consume Telegram link token after terminal error"
        );
      });
    }
    throw error;
  }
}

async function rejectLink(token) {
  const payload = await getPendingPayload(token);
  await consumePendingLink(token, payload.userId);
  return { rejected: true };
}

async function unlinkTelegram(authUser) {
  const user = await User.findById(authUser._id);
  if (!user || !user.isActive) {
    throw new TelegramLinkError(
      ERROR_CODES.USER_NOT_FOUND,
      "User not found or deactivated",
      { httpStatus: 404 }
    );
  }

  await cancelLinkRequest(user).catch((error) => {
    logger.warn(
      { err: error, userId: user._id.toString() },
      "Failed to cancel pending Telegram link during unlink"
    );
  });

  if (!user.telegramChatId) {
    return user;
  }

  const updated = await User.findByIdAndUpdate(
    user._id,
    {
      $unset: {
        telegramChatId: 1,
        telegramUsername: 1,
        telegramLinkedAt: 1,
      },
    },
    { new: true }
  );

  return updated || user;
}

module.exports = {
  createLinkRequest,
  cancelLinkRequest,
  previewLink,
  confirmLink,
  rejectLink,
  unlinkTelegram,
  toPublicAccount,
  displayNameFor,
  normalizeChatId,
  normalizeUsername,
};
