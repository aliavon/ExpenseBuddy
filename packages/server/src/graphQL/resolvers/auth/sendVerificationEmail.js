const { GraphQLError } = require("graphql");
const { generateVerificationToken } = require("../../../auth/jwtUtils");
const { sendVerificationEmail } = require("../../../auth/emailService");
const { User } = require("../../../database/schemas");
const {
  withValidationCurried,
  sendVerificationEmailSchema,
} = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function sendEmail(parent, args) {
  const { email } = args;

  try {
    const user = await User.findOne({
      email: email.toLowerCase(),
      isActive: true,
    });

    if (!user) {
      throw new GraphQLError("User not found or account is deactivated", {
        extensions: { code: ERROR_CODES.USER_NOT_FOUND },
      });
    }

    if (user.isEmailVerified) {
      return true;
    }

    const verificationToken = generateVerificationToken({
      userId: user._id,
      email: user.email,
    });

    const expirationDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await User.findByIdAndUpdate(
      user._id,
      {
        emailVerificationToken: verificationToken,
        emailVerificationExpires: expirationDate,
      },
      { new: true }
    );

    try {
      await sendVerificationEmail(email, verificationToken, user.firstName);
    } catch (emailError) {
      console.warn("Failed to send verification email:", emailError.message);
    }

    return true;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to send verification email", {
      extensions: { code: ERROR_CODES.SEND_VERIFICATION_EMAIL_FAILED },
    });
  }
}

const wrappedSendVerificationEmail = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.SEND_VERIFICATION_EMAIL_FAILED,
  defaultErrorMessage: "Failed to send verification email",
})(withValidationCurried(sendVerificationEmailSchema)(sendEmail));

module.exports = wrappedSendVerificationEmail;
module.exports.sendVerificationEmailResolver = sendEmail;
