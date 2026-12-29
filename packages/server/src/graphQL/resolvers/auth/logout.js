const { GraphQLError } = require("graphql");
const { verifyRefreshToken } = require("../../../auth/jwtUtils");
const { blacklistToken } = require("../../../auth/redisClient");
const {
  readRefreshToken,
  clearRefreshCookie,
} = require("../../../auth/refreshCookie");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

/**
 * Logout: blacklists the access token of this request and the refresh token of the same user
 * (the httpOnly cookie, or the argument), and clears the cookie. A request whose access token
 * has already expired can still end its session by presenting a valid refresh token.
 */
async function logout(parent, args, context) {
  const { auth } = context;
  const refreshToken = args?.refreshToken || readRefreshToken(context);

  if (!auth || !auth.isAuthenticated) {
    return logoutWithRefreshTokenOnly(refreshToken, context);
  }

  // the auth context already extracted and verified the bearer token; the raw
  // request headers are a Fetch Headers object and have no .authorization
  const token = auth.token;
  if (!token) {
    throw new GraphQLError("No authorization header found", {
      extensions: { code: ERROR_CODES.NO_AUTH_HEADER },
    });
  }

  try {
    await blacklistToken(token, "user_logout");
    await revokeRefreshToken(refreshToken, auth.user);
    clearRefreshCookie(context);
    return true;
  } catch (error) {
    console.error("Failed to blacklist token during logout:", error);
    throw new GraphQLError("Logout failed", {
      extensions: { code: ERROR_CODES.LOGOUT_FAILED },
    });
  }
}

async function logoutWithRefreshTokenOnly(refreshToken, context) {
  let payload = null;
  if (refreshToken) {
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch (error) {
      payload = null;
    }
  }
  clearRefreshCookie(context);
  if (!payload) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }
  await blacklistToken(refreshToken, "user_logout");
  return true;
}

// A refresh token that is invalid or belongs to someone else is ignored: the
// session being closed is the caller's own, and a bad token has nothing to revoke.
async function revokeRefreshToken(refreshToken, user) {
  if (!refreshToken) return;
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    return;
  }
  if (String(payload.userId) !== String(user.id)) return;
  await blacklistToken(refreshToken, "user_logout");
}

// Export wrapped function as default
const wrappedLogout = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.LOGOUT_FAILED,
  defaultErrorMessage: "User logout failed",
})(logout);

module.exports = wrappedLogout;
// Export unwrapped function for testing
module.exports.logoutResolver = logout;
