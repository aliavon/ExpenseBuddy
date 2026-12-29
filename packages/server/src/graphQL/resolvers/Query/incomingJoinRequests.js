const { GraphQLError } = require("graphql");
const { FAMILY_ROLES, hasFamilyRole } = require("../../../auth/familyRole");
const { FamilyJoinRequest } = require("../../../database/schemas");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function incomingJoinRequests(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  try {
    if (!hasFamilyRole(auth.user, auth.user.familyId, FAMILY_ROLES.OWNER)) {
      return [];
    }
    const familyIds = [auth.user.familyId];

    const requests = await FamilyJoinRequest.find({
      familyId: { $in: familyIds },
      status: "PENDING",
      isActive: true,
    })
      .populate("userId", "firstName lastName email")
      .populate("familyId", "name description")
      .sort({ requestedAt: -1 })
      .lean();

    return requests;
  } catch (error) {
    console.error("Error in incomingJoinRequests:", error);
    throw new GraphQLError("Failed to fetch incoming join requests", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedIncomingJoinRequests = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.GET_FAMILY_REQUESTS_FAILED,
  defaultErrorMessage: "Failed to fetch incoming family join requests",
})(incomingJoinRequests);

module.exports = wrappedIncomingJoinRequests;
module.exports.incomingJoinRequestsResolver = incomingJoinRequests;
