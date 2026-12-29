const { GraphQLError } = require("graphql");
const { FamilyJoinRequest } = require("../../../database/schemas");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function myJoinRequests(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  try {
    const requests = await FamilyJoinRequest.find({
      userId: auth.user._id,
      isActive: true,
    })
      .populate("familyId", "name description isActive")
      .populate("ownerId", "firstName lastName email")
      .sort({ requestedAt: -1 })
      .lean();

    return requests;
  } catch (error) {
    console.error("Error in myJoinRequests:", error);
    throw new GraphQLError("Failed to fetch join requests", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedMyJoinRequests = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.GET_FAMILY_REQUESTS_FAILED,
  defaultErrorMessage: "Failed to fetch family join requests",
})(myJoinRequests);

module.exports = wrappedMyJoinRequests;
module.exports.myJoinRequestsResolver = myJoinRequests;
