const DEV_ACCESS_SECRET = "dev-access-secret-change-in-production";
const DEV_REFRESH_SECRET = "dev-refresh-secret-change-in-production";
const PUBLIC_DEFAULTS = new Set([DEV_ACCESS_SECRET, DEV_REFRESH_SECRET]);

function readSecret(env, name, devFallback) {
  const value = env[name];
  const usable = typeof value === "string" && value.trim() !== "";

  if (env.NODE_ENV === "production") {
    if (!usable || PUBLIC_DEFAULTS.has(value)) {
      throw new Error(
        `${name} must be set to a private value when NODE_ENV=production`
      );
    }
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

// Throws at load time in production when a secret is missing or is the public
// development default, so a misconfigured deployment never signs tokens.
function loadAuthConfig(env = process.env) {
  return Object.freeze({
    accessTokenSecret: readSecret(env, "JWT_ACCESS_SECRET", DEV_ACCESS_SECRET),
    refreshTokenSecret: readSecret(
      env,
      "JWT_REFRESH_SECRET",
      DEV_REFRESH_SECRET
    ),
    accessTokenExpiry: env.JWT_ACCESS_EXPIRY || "1h",
    refreshTokenExpiry: env.JWT_REFRESH_EXPIRY || "7d",
    invitationTokenExpiry: env.JWT_INVITATION_EXPIRY || "24h",
    verificationTokenExpiry: env.JWT_VERIFICATION_EXPIRY || "24h",
  });
}

module.exports = Object.freeze({ ...loadAuthConfig(), loadAuthConfig });
