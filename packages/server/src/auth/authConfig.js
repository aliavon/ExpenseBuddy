const DEV_ACCESS_SECRET = "dev-access-secret-change-in-production";
const DEV_REFRESH_SECRET = "dev-refresh-secret-change-in-production";
const PUBLIC_DEFAULTS = new Set([DEV_ACCESS_SECRET, DEV_REFRESH_SECRET]);
const MIN_SECRET_LENGTH = 32;
// the example values shipped in .env.example and the development defaults: anyone can read them
const PLACEHOLDER = /^your-|change-in-production|min-32-chars/i;

function assertPrivateSecret(name, value) {
  const usable = typeof value === "string" && value.trim() !== "";
  if (
    !usable ||
    PUBLIC_DEFAULTS.has(value) ||
    PLACEHOLDER.test(value) ||
    value.length < MIN_SECRET_LENGTH
  ) {
    throw new Error(
      `${name} must be set to a private value of at least ${MIN_SECRET_LENGTH} characters when NODE_ENV=production`
    );
  }
}

function readSecret(env, name, devFallback) {
  const value = env[name];
  const usable = typeof value === "string" && value.trim() !== "";

  if (env.NODE_ENV === "production") {
    assertPrivateSecret(name, value);
    return value;
  }

  if (!usable) {
    if (env.NODE_ENV !== "test") {
      // eslint-disable-next-line no-console
      console.warn(`${name} is not set, using the public development secret`);
    }
    return devFallback;
  }
  return value;
}

const FAIL_MODES = ["open", "closed"];

// closed: a request is rejected when the revocation list cannot be consulted;
// open: it is accepted with a warning. Production defaults to closed.
function readFailMode(env) {
  const mode =
    env.REVOCATION_FAIL_MODE ||
    (env.NODE_ENV === "production" ? "closed" : "open");
  if (!FAIL_MODES.includes(mode)) {
    throw new Error(
      `REVOCATION_FAIL_MODE must be one of ${FAIL_MODES.join(", ")}`
    );
  }
  return mode;
}

// Throws at load time in production when a secret is missing or is the public
// development default, so a misconfigured deployment never signs tokens.
function loadAuthConfig(env = process.env) {
  // the email-change token secret is read straight from the environment where it is used
  if (env.NODE_ENV === "production") {
    assertPrivateSecret("JWT_EMAIL_SECRET", env.JWT_EMAIL_SECRET);
  }
  return Object.freeze({
    accessTokenSecret: readSecret(env, "JWT_ACCESS_SECRET", DEV_ACCESS_SECRET),
    refreshTokenSecret: readSecret(
      env,
      "JWT_REFRESH_SECRET",
      DEV_REFRESH_SECRET
    ),
    revocationFailMode: readFailMode(env),
    accessTokenExpiry: env.JWT_ACCESS_EXPIRY || "1h",
    refreshTokenExpiry: env.JWT_REFRESH_EXPIRY || "7d",
    invitationTokenExpiry: env.JWT_INVITATION_EXPIRY || "24h",
    verificationTokenExpiry: env.JWT_VERIFICATION_EXPIRY || "24h",
  });
}

// "24h" -> "24 hours", for text shown to users next to a token's real lifetime
function describeLifetime(expiry) {
  const match = /^(\d+)\s*([smhd])$/.exec(String(expiry));
  if (!match) return String(expiry);
  const units = { s: "second", m: "minute", h: "hour", d: "day" };
  const count = Number(match[1]);
  return `${count} ${units[match[2]]}${count === 1 ? "" : "s"}`;
}

module.exports = Object.freeze({
  ...loadAuthConfig(),
  loadAuthConfig,
  describeLifetime,
});
