const { GraphQLError } = require("graphql");
const bcrypt = require("bcryptjs");
const {
  generateAccessToken,
  generateRefreshToken,
} = require("../../../auth/jwtUtils");
const { buildTokenPayload } = require("../../../auth/tokenPayload");
const { setRefreshCookie } = require("../../../auth/refreshCookie");
const {
  assertNotLimited,
  recordFailure,
  clearEmail,
} = require("../../../auth/rateLimiter");
const { User } = require("../../../database/schemas");
const { withValidationCurried, loginSchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function login(parent, args, context) {
  const { input } = args;
  const { email, password } = input;
  const who = { address: context?.clientAddress, email: email.toLowerCase() };

  // Failed attempts are counted per address and per email; once either is over its limit
  // even a correct password is refused until the window ends.
  await assertNotLimited("login", who);

  const user = await User.findOne({
    email: email.toLowerCase(),
    isActive: true,
  })
    .select("+password")
    .populate("familyId");

  if (!user) {
    await recordFailure("login", who);
    throw new GraphQLError("Invalid email or password", {
      extensions: { code: ERROR_CODES.INVALID_CREDENTIALS },
    });
  }

  const isValidPassword = await bcrypt.compare(password, user.password);
  if (!isValidPassword) {
    await recordFailure("login", who);
    throw new GraphQLError("Invalid email or password", {
      extensions: { code: ERROR_CODES.INVALID_CREDENTIALS },
    });
  }

  await clearEmail("login", who.email);

  if (user.mustResetPassword) {
    throw new GraphQLError("Password reset required before logging in", {
      extensions: { code: ERROR_CODES.PASSWORD_RESET_REQUIRED },
    });
  }

  if (!user.isEmailVerified) {
    throw new GraphQLError("Verify your email address before signing in", {
      extensions: { code: ERROR_CODES.EMAIL_NOT_VERIFIED },
    });
  }

  if (!user.isActive) {
    throw new GraphQLError("Account is deactivated", {
      extensions: { code: ERROR_CODES.ACCOUNT_DEACTIVATED },
    });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokenPayload = buildTokenPayload(user);
  const accessToken = generateAccessToken(tokenPayload);
  const refreshToken = generateRefreshToken(tokenPayload);

  const userPlain =
    typeof user.toObject === "function" ? user.toObject() : user;
  const userForResponse = {
    ...userPlain,
    id: user._id.toString(),
    familyId: user.familyId ? user.familyId._id : null,
  };

  // the refresh token travels as an httpOnly cookie; the body carries it only when there is no
  // response to set a cookie on
  const delivered = setRefreshCookie(context, refreshToken);

  return {
    accessToken,
    refreshToken: delivered ? null : refreshToken,
    user: userForResponse,
  };
}

const wrappedLogin = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.LOGIN_FAILED,
  defaultErrorMessage: "User login failed",
})(withValidationCurried(loginSchema)(login));

module.exports = wrappedLogin;
module.exports.loginResolver = login;
