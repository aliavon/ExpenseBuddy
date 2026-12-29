const { GraphQLError } = require("graphql");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const {
  generateVerificationToken,
  verifyInvitationToken,
} = require("../../../auth/jwtUtils");
const { FAMILY_ROLES } = require("../../../auth/familyRole");
const { consume } = require("../../../auth/rateLimiter");
const { sendVerificationEmail } = require("../../../auth/emailService");
const { User, Family, Currency } = require("../../../database/schemas");
const { withValidationCurried, registerSchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

const REGISTRATION_MESSAGE =
  "Registration successful! Please check your email to activate your account.";

function invalidInvitation() {
  return new GraphQLError("Invalid or expired invitation", {
    extensions: { code: ERROR_CODES.INVALID_INVITATION },
  });
}

// An invitation token is a signed promise to one email address: it must verify, name the
// registering email and point at a family that still exists.
async function resolveInvitation(invitationToken, email) {
  let payload;
  try {
    payload = verifyInvitationToken(invitationToken);
  } catch (error) {
    throw invalidInvitation();
  }

  if (String(payload.inviteeEmail).toLowerCase() !== email) {
    throw invalidInvitation();
  }

  const family = await Family.findOne({
    _id: payload.familyId,
    isActive: true,
  });
  if (!family) {
    throw invalidInvitation();
  }

  return {
    familyId: family._id,
    roleInFamily:
      payload.role === FAMILY_ROLES.ADMIN
        ? FAMILY_ROLES.ADMIN
        : FAMILY_ROLES.MEMBER,
  };
}

/**
 * Register a new user with email/password and family creation or joining.
 * A registration for an already used email returns the same response as a new one and sends
 * nothing, so the endpoint does not reveal which emails have accounts.
 */
async function register(parent, args, context) {
  const { input } = args;
  const {
    firstName,
    lastName,
    middleName = "",
    password,
    familyName,
    inviteCode,
    invitationToken,
  } = input;
  const email = input.email.toLowerCase();

  await consume("register", { address: context?.clientAddress, email });

  // Everything that can reject the request runs before the existing-email check, so a
  // rejection does not depend on whether the email is registered.
  let familyId = null;
  let roleInFamily = FAMILY_ROLES.MEMBER;
  let newFamily = null;

  if (invitationToken) {
    ({ familyId, roleInFamily } = await resolveInvitation(
      invitationToken,
      email
    ));
  } else if (inviteCode) {
    const family = await Family.findOne({
      inviteCode,
      isActive: true,
      inviteCodeExpires: { $gt: new Date() },
    });
    if (!family) {
      throw new GraphQLError("Invalid or expired invite code", {
        extensions: { code: ERROR_CODES.INVALID_INVITE_CODE },
      });
    }

    familyId = family._id;
  } else if (familyName) {
    const defaultCurrency = await Currency.findOne({ code: "USD" });
    if (!defaultCurrency) {
      throw new GraphQLError("Default currency not found", {
        extensions: { code: ERROR_CODES.DEFAULT_CURRENCY_NOT_FOUND },
      });
    }

    newFamily = {
      _id: new mongoose.Types.ObjectId(),
      name: familyName,
      description: "",
      currency: defaultCurrency._id,
      timezone: "UTC",
      isActive: true,
    };
    familyId = newFamily._id;
    roleInFamily = FAMILY_ROLES.OWNER;
  }

  if (await User.exists({ email })) {
    // spend the same hashing time as a real registration
    await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    return { success: true, message: REGISTRATION_MESSAGE };
  }

  // The password is stored by the User pre-save hook, which hashes it
  const user = await User.create({
    firstName,
    lastName,
    middleName,
    email,
    password,
    familyId,
    roleInFamily,
    isEmailVerified: false,
    isVerified: false,
    isActive: true,
  });

  if (newFamily) {
    try {
      await Family.create({ ...newFamily, ownerId: user._id });
    } catch (error) {
      await User.deleteOne({ _id: user._id });
      throw error;
    }
  }

  // Generate email verification token
  const verificationToken = generateVerificationToken({
    userId: user._id,
    email: user.email,
  });

  // Save verification token to user
  await User.findByIdAndUpdate(user._id, {
    emailVerificationToken: verificationToken,
    emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
  });

  // Send verification email (don't block registration if it fails)
  try {
    await sendVerificationEmail(email, verificationToken, firstName);
  } catch (error) {
    console.warn("Failed to send verification email:", error.message);
    // Still return success - user can request new verification email later
  }

  return { success: true, message: REGISTRATION_MESSAGE };
}

// Export wrapped function as default
const wrappedRegister = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.REGISTER_FAILED,
  defaultErrorMessage: "User registration failed",
})(withValidationCurried(registerSchema)(register));

module.exports = wrappedRegister;
// Export unwrapped function for testing
module.exports.registerResolver = register;
