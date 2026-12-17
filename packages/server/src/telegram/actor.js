const { User, Family } = require("../database/schemas");
const ERROR_CODES = require("../constants/errorCodes");
const { TelegramLinkError } = require("./errors");
const { CHAT_ID_PATTERN } = require("./constants");
const { DEFAULT_TIME_ZONE } = require("./dateRanges");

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

async function resolveActor(chatId) {
  const telegramChatId = normalizeChatId(chatId);
  const user = await User.findOne({ telegramChatId, isActive: true });
  if (!user) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_NOT_LINKED,
      "Telegram is not linked",
      { httpStatus: 404 }
    );
  }

  let family = null;
  if (user.familyId) {
    family = await Family.findOne({ _id: user.familyId, isActive: true });
  }

  return {
    user,
    family,
    familyId: family ? family._id : null,
    timeZone: family?.timezone || DEFAULT_TIME_ZONE,
  };
}

function requireFamilyActor(actor) {
  if (!actor.familyId) {
    throw new TelegramLinkError(
      ERROR_CODES.USER_NOT_IN_FAMILY,
      "Join a family in the app before adding purchases.",
      { httpStatus: 409 }
    );
  }
  return actor;
}

module.exports = {
  normalizeChatId,
  resolveActor,
  requireFamilyActor,
};
