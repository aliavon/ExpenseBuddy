const { GraphQLError } = require("graphql");
const {
  verifyRefreshToken,
  generateAccessToken,
  generateRefreshToken,
} = require("../../../auth/jwtUtils");
const { buildTokenPayload } = require("../../../auth/tokenPayload");
const {
  isTokenBlacklisted,
  blacklistToken,
} = require("../../../auth/redisClient");
const { User } = require("../../../database/schemas");
const { withValidationCurried, refreshTokenSchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

/**
 * Refresh access token using refresh token
 */
async function refreshToken(parent, args) {
  const { token } = args;

  if (!token) {
    throw new GraphQLError("Refresh token is required", {
      extensions: { code: ERROR_CODES.MISSING_REFRESH_TOKEN },
    });
  }

  // Check if token is blacklisted
  const isBlacklisted = await isTokenBlacklisted(token);
  if (isBlacklisted) {
    throw new GraphQLError("Token has been revoked", {
      extensions: { code: ERROR_CODES.TOKEN_REVOKED },
    });
  }

  // Verify refresh token
  let decoded;
  try {
    decoded = verifyRefreshToken(token);
  } catch (error) {
    throw new GraphQLError("Invalid or expired refresh token", {
      extensions: { code: ERROR_CODES.INVALID_REFRESH_TOKEN },
    });
  }

  // Find user by ID from token
  const user = await User.findOne({
    _id: decoded.userId,
    isActive: true,
  }).populate("familyId");

  if (!user) {
    throw new GraphQLError("User not found or deactivated", {
      extensions: { code: ERROR_CODES.USER_NOT_FOUND },
    });
  }

  if (user.mustResetPassword) {
    throw new GraphQLError("Password reset required before logging in", {
      extensions: { code: ERROR_CODES.PASSWORD_RESET_REQUIRED },
    });
  }

  if ((decoded.tokenVersion || 0) !== (user.tokenVersion || 0)) {
    throw new GraphQLError("Invalid or expired refresh token", {
      extensions: { code: ERROR_CODES.INVALID_REFRESH_TOKEN },
    });
  }

  // Rotation: the presented refresh token is single-use
  await blacklistToken(token, "refresh_rotated");

  const tokenPayload = buildTokenPayload(user);
  const newAccessToken = generateAccessToken(tokenPayload);
  const newRefreshToken = generateRefreshToken(tokenPayload);

  const userPlain =
    typeof user.toObject === "function" ? user.toObject() : user;

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    user: {
      ...userPlain,
      id: String(user._id),
      familyId: tokenPayload.familyId,
    },
  };
}

// Export wrapped function as default
const wrappedRefreshToken = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.REFRESH_TOKEN_FAILED,
  defaultErrorMessage: "Token refresh failed",
})(withValidationCurried(refreshTokenSchema)(refreshToken));

module.exports = wrappedRefreshToken;
// Export unwrapped function for testing
module.exports.refreshTokenResolver = refreshToken;
