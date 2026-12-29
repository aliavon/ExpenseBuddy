const { GraphQLError } = require("graphql");
const bcrypt = require("bcryptjs");
const { verifyPasswordResetToken } = require("../../../auth/jwtUtils");
const { consume } = require("../../../auth/rateLimiter");
const { User } = require("../../../database/schemas");
const { withValidationCurried, resetPasswordSchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");

/**
 * Reset user password with reset token
 */
async function resetPass(parent, args, context) {
  const { token, newPassword } = args.input;

  // by address only: the token, not an email, identifies the account
  await consume("passwordReset", { address: context?.clientAddress });

  try {
    // Clean token from invisible characters that might be added during copy/paste
    const cleanToken = token.trim().replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "");

    // Verify JWT token
    const decodedToken = verifyPasswordResetToken(cleanToken);

    if (
      !decodedToken ||
      !decodedToken.userId ||
      decodedToken.type !== "password_reset"
    ) {
      throw new GraphQLError("Invalid or expired reset token", {
        extensions: { code: "PASSWORD_RESET_FAILED" },
      });
    }

    // The link is valid only while it is the one most recently issued
    const user = await User.findById(decodedToken.userId).select(
      "+passwordResetToken +passwordResetExpires"
    );

    if (
      !user ||
      !user.isActive ||
      user.passwordResetToken !== cleanToken ||
      !user.passwordResetExpires ||
      user.passwordResetExpires <= new Date()
    ) {
      throw new GraphQLError("Invalid or expired reset token", {
        extensions: { code: "PASSWORD_RESET_FAILED" },
      });
    }

    // Hash the new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Single use: the stored token is cleared, and bumping tokenVersion ends
    // every session issued before the reset
    await User.findByIdAndUpdate(user._id, {
      $set: {
        password: hashedPassword,
        mustResetPassword: false,
        // the reset link went to the mailbox, so following it proves the address
        isEmailVerified: true,
        updatedAt: new Date(),
      },
      $unset: { passwordResetToken: "", passwordResetExpires: "" },
      $inc: { tokenVersion: 1 },
    });

    return true;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    // Handle JWT errors specifically
    if (
      error.message &&
      error.message.includes("Invalid password reset token")
    ) {
      throw new GraphQLError("Invalid or expired reset token", {
        extensions: { code: "PASSWORD_RESET_FAILED" },
      });
    }

    throw new GraphQLError("Password reset failed", {
      extensions: { code: "PASSWORD_RESET_FAILED" },
    });
  }
}

// Export wrapped function as default
const wrappedResetPassword = withErrorHandlingCurried({
  defaultErrorCode: "PASSWORD_RESET_FAILED",
  defaultErrorMessage: "Password reset failed",
})(withValidationCurried(resetPasswordSchema)(resetPass));

module.exports = wrappedResetPassword;
// Export unwrapped function for testing
module.exports.resetPasswordResolver = resetPass;
