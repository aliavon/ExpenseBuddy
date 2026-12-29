const { GraphQLError } = require("graphql");
const { leftFamily } = require("../../../auth/familyRole");
const { Family, User } = require("../../../database/schemas");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function leaveFamilyResolver(parent, args, context) {
  try {
    if (!context.auth || !context.auth.user) {
      throw new GraphQLError("You must be logged in to leave a family", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    const user = context.auth.user;

    if (!user.familyId) {
      throw new GraphQLError("You are not a member of any family", {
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

    if (family.ownerId.toString() === user._id.toString()) {
      throw new GraphQLError(
        "Family owner cannot leave the family. Transfer ownership or delete the family first.",
        {
          extensions: { code: ERROR_CODES.VALIDATION_ERROR },
        }
      );
    }

    await User.findByIdAndUpdate(user._id, leftFamily(), { new: true });

    return true;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to leave family", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedLeaveFamily = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
  defaultErrorMessage: "Failed to leave family",
})(leaveFamilyResolver);

module.exports = wrappedLeaveFamily;
module.exports.leaveFamilyResolver = leaveFamilyResolver;
