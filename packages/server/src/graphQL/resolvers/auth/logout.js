const { GraphQLError } = require("graphql");
const { verifyRefreshToken } = require("../../../auth/jwtUtils");
const { blacklistToken } = require("../../../auth/redisClient");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

/**
 * Logout: blacklists the access token of this request and, when the client
 * sends it, the refresh token of the same user.
 */
async function logout(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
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
    await revokeRefreshToken(args?.refreshToken, auth.user);
    return true;
  } catch (error) {
    console.error("Failed to blacklist token during logout:", error);
    throw new GraphQLError("Logout failed", {
      extensions: { code: ERROR_CODES.LOGOUT_FAILED },
    });
  }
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
