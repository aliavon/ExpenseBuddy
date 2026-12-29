const { GraphQLError } = require("graphql");
const { generatePasswordResetToken } = require("../../../auth/jwtUtils");
const { sendPasswordResetEmail } = require("../../../auth/emailService");
const { consume } = require("../../../auth/rateLimiter");
const { User } = require("../../../database/schemas");
const {
  withValidationCurried,
  requestPasswordResetSchema,
} = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function requestReset(parent, args, context) {
  const { email } = args;

  await consume("passwordReset", {
    address: context?.clientAddress,
    email: email.toLowerCase(),
  });

  try {
    const user = await User.findOne({
      email: email.toLowerCase(),
      isActive: true,
    });

    if (!user) {
      return true;
    }

    const resetToken = generatePasswordResetToken({
      userId: user._id,
      email: user.email,
      type: "password_reset",
    });

    const expirationDate = new Date(Date.now() + 60 * 60 * 1000);

    await User.findByIdAndUpdate(
      user._id,
      {
        passwordResetToken: resetToken,
        passwordResetExpires: expirationDate,
      },
      { new: true }
    );

    try {
      await sendPasswordResetEmail(email, resetToken, user.firstName);
    } catch (emailError) {
      console.warn("Failed to send password reset email:", emailError.message);

      if (process.env.NODE_ENV !== "production") {
        const resetLink = `${
          process.env.CLIENT_URL || "http://localhost:3000"
        }/auth/reset/${resetToken}`;
        console.log("\n🔗 PASSWORD RESET LINK (Development Mode):");
        console.log(`User: ${email}`);
        console.log(`Reset Link: ${resetLink}`);
        console.log("Copy this link to test password reset\n");
      }
    }

    return true;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to request password reset", {
      extensions: { code: ERROR_CODES.REQUEST_PASSWORD_RESET_FAILED },
    });
  }
}

const wrappedRequestPasswordReset = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.REQUEST_PASSWORD_RESET_FAILED,
  defaultErrorMessage: "Failed to request password reset",
})(withValidationCurried(requestPasswordResetSchema)(requestReset));

module.exports = wrappedRequestPasswordReset;
module.exports.requestPasswordResetResolver = requestReset;
