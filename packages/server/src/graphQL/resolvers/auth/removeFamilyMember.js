const { GraphQLError } = require("graphql");
const {
  FAMILY_ROLES,
  hasFamilyRole,
  leftFamily,
} = require("../../../auth/familyRole");
const { User } = require("../../../database/schemas");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function removeFamilyMember(parent, args, context) {
  const { userId } = args;
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  if (!auth.user.familyId) {
    throw new GraphQLError("User is not part of any family", {
      extensions: { code: ERROR_CODES.USER_NOT_IN_FAMILY },
    });
  }

  try {
    if (!hasFamilyRole(auth.user, auth.user.familyId, FAMILY_ROLES.OWNER)) {
      throw new GraphQLError(
        "Unauthorized: Only family owners can remove members",
        {
          extensions: { code: ERROR_CODES.UNAUTHORIZED },
        }
      );
    }

    const userToRemove = await User.findById(userId)
      .select("familyId roleInFamily firstName lastName")
      .lean();

    if (!userToRemove) {
      throw new GraphQLError("User not found", {
        extensions: { code: ERROR_CODES.USER_NOT_FOUND },
      });
    }

    if (userToRemove.familyId.toString() !== auth.user.familyId.toString()) {
      throw new GraphQLError("User is not a member of your family", {
        extensions: { code: ERROR_CODES.USER_NOT_IN_FAMILY },
      });
    }

    if (userToRemove.roleInFamily === "OWNER") {
      throw new GraphQLError("Cannot remove family owner", {
        extensions: { code: ERROR_CODES.CANNOT_REMOVE_OWNER },
      });
    }

    await User.findByIdAndUpdate(userId, leftFamily());

    return true;
  } catch (error) {
    console.error("Error in removeFamilyMember:", error);
    if (error instanceof GraphQLError) {
      throw error;
    }
    throw new GraphQLError("Failed to remove family member", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedRemoveFamilyMember = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.REMOVE_FAMILY_MEMBER_FAILED,
  defaultErrorMessage: "Failed to remove family member",
})(removeFamilyMember);

module.exports = wrappedRemoveFamilyMember;
module.exports.removeFamilyMemberResolver = removeFamilyMember;
