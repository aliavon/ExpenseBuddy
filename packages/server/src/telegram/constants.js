const TOKEN_BYTES = 32;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;
const BOT_USERNAME_PATTERN = /^[A-Za-z0-9_]{5,32}$/;
const CHAT_ID_PATTERN = /^-?\d{1,20}$/;
const TELEGRAM_USERNAME_PATTERN = /^[A-Za-z0-9_]{5,32}$/;
const DEFAULT_TTL_SECONDS = 10 * 60;
const MIN_TTL_SECONDS = 60;
const MAX_TTL_SECONDS = 60 * 60;
const MIN_BOT_SECRET_LENGTH = 32;
const REDIS_TOKEN_PREFIX = "telegram_link:token:";
const REDIS_USER_PREFIX = "telegram_link:user:";
const INTERNAL_PATH_PREFIX = "/internal/telegram";
const MAX_BODY_BYTES = 4096;

function getLinkTtlSeconds() {
  const parsed = parseInt(process.env.TELEGRAM_LINK_TTL_SECONDS, 10);
  if (
    Number.isFinite(parsed) &&
    parsed >= MIN_TTL_SECONDS &&
    parsed <= MAX_TTL_SECONDS
  ) {
    return parsed;
  }
  return DEFAULT_TTL_SECONDS;
}

function getBotUsername() {
  const raw = (process.env.TELEGRAM_BOT_USERNAME || "")
    .trim()
    .replace(/^@/, "");
  if (!BOT_USERNAME_PATTERN.test(raw)) {
    return null;
  }
  return raw;
}

function getBotSecret() {
  const secret = process.env.TELEGRAM_BOT_SECRET;
  if (typeof secret !== "string" || secret.length < MIN_BOT_SECRET_LENGTH) {
    return null;
  }
  return secret;
}

// The previous secret is accepted next to the current one for the time a rotation takes: set
// the new value as TELEGRAM_BOT_SECRET, the old one as TELEGRAM_BOT_SECRET_PREVIOUS, restart the
// bot with the new one, then drop the old one.
function getBotSecrets() {
  return [
    process.env.TELEGRAM_BOT_SECRET,
    process.env.TELEGRAM_BOT_SECRET_PREVIOUS,
  ].filter(
    (secret) =>
      typeof secret === "string" && secret.length >= MIN_BOT_SECRET_LENGTH
  );
}

function isTelegramLinkingConfigured() {
  return Boolean(getBotUsername() && getBotSecret());
}

function buildDeepLink(token) {
  const username = getBotUsername();
  if (!username || !TOKEN_PATTERN.test(token)) {
    return null;
  }
  return `https://t.me/${username}?start=${token}`;
}

function tokenKey(token) {
  return `${REDIS_TOKEN_PREFIX}${token}`;
}

function userLinkKey(userId) {
  return `${REDIS_USER_PREFIX}${userId}`;
}

module.exports = {
  TOKEN_BYTES,
  TOKEN_PATTERN,
  BOT_USERNAME_PATTERN,
  CHAT_ID_PATTERN,
  TELEGRAM_USERNAME_PATTERN,
  DEFAULT_TTL_SECONDS,
  MIN_BOT_SECRET_LENGTH,
  REDIS_TOKEN_PREFIX,
  REDIS_USER_PREFIX,
  INTERNAL_PATH_PREFIX,
  MAX_BODY_BYTES,
  getLinkTtlSeconds,
  getBotUsername,
  getBotSecret,
  getBotSecrets,
  isTelegramLinkingConfigured,
  buildDeepLink,
  tokenKey,
  userLinkKey,
};
