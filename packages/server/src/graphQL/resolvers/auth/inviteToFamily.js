const { GraphQLError } = require("graphql");
const { FAMILY_ROLES, hasFamilyRole } = require("../../../auth/familyRole");
const { sendFamilyInvitationEmail } = require("../../../auth/emailService");
const { generateInvitationToken } = require("../../../auth/jwtUtils");
const { Family, User } = require("../../../database/schemas");
const {
  withValidationCurried,
  inviteToFamilySchema,
} = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function inviteToFamily(parent, args, context) {
  const { input } = args;

  try {
    if (!context.auth || !context.auth.user) {
      throw new GraphQLError("You must be logged in to invite family members", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    const user = context.auth.user;

    if (!user.familyId) {
      throw new GraphQLError(
        "You must be a member of a family to invite others",
        {
          extensions: { code: ERROR_CODES.VALIDATION_ERROR },
        }
      );
    }

    if (input.role === "OWNER") {
      throw new GraphQLError("Cannot invite users with OWNER role", {
        extensions: { code: ERROR_CODES.VALIDATION_ERROR },
      });
    }

    const family = await Family.findById(user.familyId);

    if (!family) {
      throw new GraphQLError("Family not found", {
        extensions: { code: ERROR_CODES.FAMILY_NOT_FOUND },
      });
    }

    if (!family.isActive) {
      throw new GraphQLError("Family is not active", {
        extensions: { code: ERROR_CODES.FAMILY_NOT_FOUND },
      });
    }

    if (
      !hasFamilyRole(user, family._id, FAMILY_ROLES.OWNER, FAMILY_ROLES.ADMIN)
    ) {
      throw new GraphQLError(
        "Only family owner or admin can invite new members",
        {
          extensions: { code: ERROR_CODES.UNAUTHENTICATED },
        }
      );
    }

    const normalizedEmail = input.email.toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
      isActive: true,
    });

    if (existingUser) {
      if (existingUser.familyId) {
        if (existingUser.familyId.toString() === family._id.toString()) {
          throw new GraphQLError(
            "This user is already a member of your family",
            {
              extensions: { code: ERROR_CODES.VALIDATION_ERROR },
            }
          );
        } else {
          throw new GraphQLError(
            "This user is already registered and in another family",
            {
              extensions: { code: ERROR_CODES.VALIDATION_ERROR },
            }
          );
        }
      }
    }

    const invitationToken = generateInvitationToken({
      inviteeEmail: normalizedEmail,
      familyId: family._id,
      familyName: family.name,
      role: input.role,
      invitedBy: user._id,
    });

    try {
      await sendFamilyInvitationEmail(
        normalizedEmail,
        invitationToken,
        family.name,
        user.email,
        input.message
      );
    } catch (emailError) {
      console.warn(
        "Failed to send family invitation email:",
        emailError.message
      );
    }

    return true;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to send family invitation", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedInviteToFamily = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
  defaultErrorMessage: "Failed to send family invitation",
})(withValidationCurried(inviteToFamilySchema)(inviteToFamily));

module.exports = wrappedInviteToFamily;
module.exports.inviteToFamilyResolver = inviteToFamily;
