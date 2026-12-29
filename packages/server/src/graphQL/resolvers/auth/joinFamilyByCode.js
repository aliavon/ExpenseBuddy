const { GraphQLError } = require("graphql");
const { FAMILY_ROLES, joinedAs } = require("../../../auth/familyRole");
const { Family, User } = require("../../../database/schemas");
const {
  withValidationCurried,
  joinFamilyByCodeSchema,
} = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function joinFamilyByCodeResolver(parent, args, context) {
  const { inviteCode } = args;

  try {
    if (!context.auth || !context.auth.user) {
      throw new GraphQLError("You must be logged in to join a family", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    const user = context.auth.user;

    if (user.familyId) {
      throw new GraphQLError("You are already a member of a family", {
        extensions: { code: ERROR_CODES.VALIDATION_ERROR },
      });
    }

    const normalizedCode = inviteCode.trim().toUpperCase();

    const family = await Family.findOne({
      inviteCode: normalizedCode,
      isActive: true,
    });

    if (!family) {
      throw new GraphQLError("Invalid invite code", {
        extensions: { code: ERROR_CODES.INVALID_INVITE_CODE },
      });
    }

    // a code without an expiry date is treated as expired
    if (!family.isInviteCodeValid()) {
      throw new GraphQLError("Invite code has expired", {
        extensions: { code: ERROR_CODES.INVITE_CODE_EXPIRED },
      });
    }

    if (family.ownerId.toString() === user._id.toString()) {
      throw new GraphQLError(
        "You cannot join your own family using invite code",
        {
          extensions: { code: ERROR_CODES.VALIDATION_ERROR },
        }
      );
    }

    await User.findByIdAndUpdate(
      user._id,
      joinedAs(family._id, FAMILY_ROLES.MEMBER),
      { new: true }
    );

    return family;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to join family", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedJoinFamilyByCode = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
  defaultErrorMessage: "Failed to join family",
})(withValidationCurried(joinFamilyByCodeSchema)(joinFamilyByCodeResolver));

module.exports = wrappedJoinFamilyByCode;
module.exports.joinFamilyByCodeResolver = joinFamilyByCodeResolver;
