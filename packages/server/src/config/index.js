const DATABASE_PORT = process.env.DATABASE_PORT || 27017;
const DATABASE_HOST = process.env.DATABASE_HOST;

// Applied with mongoose.set by the server entry point and by the test setup, so tests run with
// the query semantics production has: strictQuery true drops filter keys the schema lacks.
const mongooseGlobals = { strictQuery: true };

const mongooseConfig = {
  autoIndex: false,
  useNewUrlParser: true,
  useUnifiedTopology: true,
};

// Read on every call so a changed environment takes effect without reloading the module.
// COOKIE_SECURE=true|false forces the Secure flag of the refresh cookie; anything else leaves it
// to the request (Secure when it came over HTTPS).
function getCookieSecure() {
  const value = (process.env.COOKIE_SECURE || "").trim().toLowerCase();
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

function getSystemAdminEmails() {
  return (process.env.SYSTEM_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function listFromEnv(name) {
  return (process.env[name] || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function intFromEnv(name, fallback) {
  const value = parseInt(process.env[name], 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

// Origins that may call the API from a browser. Without CORS_ORIGIN only the client's own
// origin (CLIENT_URL) is allowed; the production client reaches the API through nginx on the
// same origin and does not need CORS at all.
function getCorsOrigins() {
  const configured = listFromEnv("CORS_ORIGIN");
  if (configured.length > 0) return configured;
  return [process.env.CLIENT_URL || "http://localhost:3000"];
}

function getGraphqlMaxDepth() {
  return intFromEnv("GRAPHQL_MAX_DEPTH", 10);
}

function isProduction() {
  return process.env.NODE_ENV === "production";
}

// Whether X-Forwarded-For can be believed: only behind a proxy that appends the address it saw
function trustsProxy() {
  return process.env.TRUST_PROXY === "true";
}

// Failures (login) or attempts (register, password reset) allowed in a window, per client
// address and per email
function getRateLimits() {
  return {
    windowSeconds: intFromEnv("RATE_LIMIT_WINDOW_SECONDS", 900),
    login: {
      perAddress: intFromEnv("RATE_LIMIT_LOGIN_PER_ADDRESS", 10),
      perEmail: intFromEnv("RATE_LIMIT_LOGIN_PER_EMAIL", 10),
    },
    register: {
      perAddress: intFromEnv("RATE_LIMIT_REGISTER_PER_ADDRESS", 10),
      perEmail: intFromEnv("RATE_LIMIT_REGISTER_PER_EMAIL", 3),
    },
    passwordReset: {
      perAddress: intFromEnv("RATE_LIMIT_RESET_PER_ADDRESS", 10),
      perEmail: intFromEnv("RATE_LIMIT_RESET_PER_EMAIL", 3),
    },
    // wrong secrets presented to /internal/telegram, per address
    telegramAuth: {
      perAddress: intFromEnv("RATE_LIMIT_TELEGRAM_AUTH_PER_ADDRESS", 10),
    },
  };
}

module.exports = {
  getCorsOrigins,
  getGraphqlMaxDepth,
  getRateLimits,
  isProduction,
  trustsProxy,
  getCookieSecure,
  getSystemAdminEmails,
  APP_CLIENT_PORT: process.env.APP_CLIENT_PORT,
  APP_SERVER_PORT: process.env.APP_SERVER_PORT || 8000,
  DATABASE_HOST: process.env.DATABASE_HOST,
  DATABASE_PORT,
  API_HOST: process.env.API_HOST || "http://localhost:3000",
  DATABASE_URL:
    DATABASE_HOST || `mongodb://expenseBuddyMongoDB:${DATABASE_PORT}/server`,
  mongooseConfig,
  mongooseGlobals,
};
