const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;
const DEFAULT_API_BASE_URL = "http://localhost:8000";
const REQUEST_TIMEOUT_MS = 10000;

function readConfig(env = process.env) {
  const token = typeof env.TELEGRAM_BOT_TOKEN === "string" ? env.TELEGRAM_BOT_TOKEN.trim() : "";
  const secret =
    typeof env.TELEGRAM_BOT_SECRET === "string" ? env.TELEGRAM_BOT_SECRET.trim() : "";
  const apiBaseUrl = (
    env.TELEGRAM_API_BASE_URL || DEFAULT_API_BASE_URL
  ).replace(/\/+$/, "");

  const errors = [];
  if (!token) {
    errors.push("TELEGRAM_BOT_TOKEN is required");
  }
  if (!secret || secret.length < 32) {
    errors.push("TELEGRAM_BOT_SECRET is required (min 32 characters)");
  }

  return {
    token,
    secret,
    apiBaseUrl,
    requestTimeoutMs: REQUEST_TIMEOUT_MS,
    tokenPattern: TOKEN_PATTERN,
    errors,
  };
}

function assertConfig(config) {
  if (config.errors.length > 0) {
    throw new Error(config.errors.join("; "));
  }
  return config;
}

module.exports = {
  TOKEN_PATTERN,
  DEFAULT_API_BASE_URL,
  REQUEST_TIMEOUT_MS,
  readConfig,
  assertConfig,
};
