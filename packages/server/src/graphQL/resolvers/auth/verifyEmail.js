const { GraphQLError } = require("graphql");
const { verifyVerificationToken } = require("../../../auth/jwtUtils");
const { User } = require("../../../database/schemas");
const { withValidationCurried, verifyEmailSchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function verifyEmail(parent, args) {
  const { token } = args;

  try {
    const decodedToken = verifyVerificationToken(token);

    if (!decodedToken || !decodedToken.userId) {
      throw new GraphQLError("Invalid or expired verification token", {
        extensions: { code: ERROR_CODES.INVALID_TOKEN },
      });
    }

    const user = await User.findOne({
      _id: decodedToken.userId,
      emailVerificationToken: token,
      emailVerificationExpires: { $gt: new Date() },
      isActive: true,
    });

    if (!user) {
      throw new GraphQLError("Invalid or expired verification token", {
        extensions: { code: ERROR_CODES.INVALID_TOKEN },
      });
    }

    if (user.isEmailVerified) {
      return true;
    }

    await User.findByIdAndUpdate(
      user._id,
      {
        isEmailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpires: null,
      },
      { new: true }
    );

    return true;
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      throw new GraphQLError("Invalid or expired verification token", {
        extensions: { code: ERROR_CODES.INVALID_TOKEN },
      });
    }

    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Email verification failed", {
      extensions: { code: ERROR_CODES.EMAIL_VERIFICATION_FAILED },
    });
  }
}

const wrappedVerifyEmail = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.EMAIL_VERIFICATION_FAILED,
  defaultErrorMessage: "Email verification failed",
})(withValidationCurried(verifyEmailSchema)(verifyEmail));

module.exports = wrappedVerifyEmail;
module.exports.verifyEmailResolver = verifyEmail;
