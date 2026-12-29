const crypto = require("crypto");
const ERROR_CODES = require("../constants/errorCodes");
const { getBotSecrets } = require("./constants");

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    crypto.timingSafeEqual(leftBuffer, leftBuffer);
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function extractProvidedSecret(headers = {}) {
  const authorization = headers.authorization || headers.Authorization;
  if (typeof authorization === "string") {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) {
      return match[1].trim();
    }
  }

  const headerSecret =
    headers["x-telegram-bot-secret"] || headers["X-Telegram-Bot-Secret"];
  if (typeof headerSecret === "string") {
    return headerSecret.trim();
  }

  return null;
}

function authorizeInternalRequest(headers) {
  const configuredSecrets = getBotSecrets();
  if (configuredSecrets.length === 0) {
    return {
      ok: false,
      httpStatus: 503,
      code: ERROR_CODES.TELEGRAM_NOT_CONFIGURED,
      message: "Telegram linking is not configured",
    };
  }

  const provided = extractProvidedSecret(headers);
  // every secret is compared, so the time taken does not tell which one matched
  const matches = configuredSecrets.map(
    (secret) => provided !== null && safeEqual(secret, provided)
  );
  if (!matches.some(Boolean)) {
    return {
      ok: false,
      httpStatus: 401,
      code: ERROR_CODES.UNAUTHORIZED,
      message: "Unauthorized",
    };
  }

  return { ok: true };
}

module.exports = {
  authorizeInternalRequest,
  extractProvidedSecret,
  safeEqual,
};
