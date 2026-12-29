const { GraphQLError } = require("graphql");
const bcrypt = require("bcryptjs");
const { User } = require("../../../database/schemas");
const {
  withValidationCurried,
  changePasswordSchema,
} = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function changePass(parent, args, context) {
  const { currentPassword, newPassword } = args.input;

  try {
    if (!context.auth || !context.auth.user) {
      throw new GraphQLError("You must be logged in to change password", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    const user = await User.findById(context.auth.user._id).select("+password");

    if (!user) {
      throw new GraphQLError("User not found", {
        extensions: { code: ERROR_CODES.USER_NOT_FOUND },
      });
    }

    if (!user.isActive) {
      throw new GraphQLError("Account is deactivated", {
        extensions: { code: ERROR_CODES.ACCOUNT_DEACTIVATED },
      });
    }

    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isCurrentPasswordValid) {
      throw new GraphQLError("Current password is incorrect", {
        extensions: { code: ERROR_CODES.INCORRECT_PASSWORD },
      });
    }

    if (currentPassword === newPassword) {
      throw new GraphQLError(
        "New password must be different from current password",
        {
          extensions: { code: ERROR_CODES.VALIDATION_ERROR },
        }
      );
    }

    const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
    const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);

    await User.findByIdAndUpdate(
      user._id,
      { password: hashedNewPassword, mustResetPassword: false },
      { new: true }
    );

    return true;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Password change failed", {
      extensions: { code: ERROR_CODES.CHANGE_PASSWORD_FAILED },
    });
  }
}

const wrappedChangePassword = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.CHANGE_PASSWORD_FAILED,
  defaultErrorMessage: "Password change failed",
})(withValidationCurried(changePasswordSchema)(changePass));

module.exports = wrappedChangePassword;
module.exports.changePasswordResolver = changePass;
