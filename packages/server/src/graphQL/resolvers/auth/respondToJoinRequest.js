const { GraphQLError } = require("graphql");
const {
  FAMILY_ROLES,
  hasFamilyRole,
  joinedAs,
} = require("../../../auth/familyRole");
const { FamilyJoinRequest, User } = require("../../../database/schemas");
const { sendFamilyJoinResponseEmail } = require("../../../auth/emailService");
const withTransaction = require("../../../database/withTransaction");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

/**
 * Respond to a family join request (approve or reject)
 * Only family owners can respond to join requests for their families
 */
async function respondToJoinRequest(parent, args, context) {
  const { auth } = context;
  const { input } = args;
  const { requestId, response, message = "" } = input;

  // Check if user is authenticated
  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  try {
    // Find the join request with populated data
    const joinRequest = await FamilyJoinRequest.findById(requestId)
      .populate("familyId", "name ownerId")
      .populate("userId", "firstName lastName email");

    if (!joinRequest || !joinRequest.isActive) {
      throw new GraphQLError("Join request not found", {
        extensions: { code: ERROR_CODES.FAMILY_JOIN_REQUEST_NOT_FOUND },
      });
    }

    // Check if the current user is the owner of the family
    if (
      !hasFamilyRole(auth.user, joinRequest.familyId._id, FAMILY_ROLES.OWNER)
    ) {
      throw new GraphQLError(
        "Only family owners can respond to join requests",
        {
          extensions: { code: ERROR_CODES.UNAUTHORIZED },
        }
      );
    }

    // Check if request is still pending
    if (joinRequest.status !== "PENDING") {
      throw new GraphQLError("Join request has already been responded to", {
        extensions: { code: ERROR_CODES.REQUEST_ALREADY_PROCESSED },
      });
    }

    const newStatus = response === "APPROVE" ? "APPROVED" : "REJECTED";
    const now = new Date();

    // The status check above only reads. The request is claimed by an update that matches
    // PENDING, and the user is moved only while they have no family, in one transaction: two
    // simultaneous approvals change the membership once, and nobody is pulled out of the family
    // they joined meanwhile.
    const { outcome, claimed } = await withTransaction(async (session) => {
      const claimed = await FamilyJoinRequest.findOneAndUpdate(
        { _id: requestId, status: "PENDING", isActive: true },
        { status: newStatus, respondedAt: now, responseMessage: message },
        { new: true, session }
      );
      if (!claimed) {
        return { outcome: "processed" };
      }
      if (response !== "APPROVE") {
        return { outcome: "done", claimed };
      }

      const moved = await User.updateOne(
        { _id: joinRequest.userId._id, familyId: null },
        joinedAs(joinRequest.familyId._id, FAMILY_ROLES.MEMBER),
        { session }
      );
      if (moved.matchedCount === 0) {
        await FamilyJoinRequest.updateOne(
          { _id: requestId },
          {
            status: "CANCELLED",
            responseMessage: "The user already belongs to a family",
          },
          { session }
        );
        return { outcome: "taken" };
      }
      return { outcome: "done", claimed };
    });

    if (outcome === "processed") {
      throw new GraphQLError("Join request has already been responded to", {
        extensions: { code: ERROR_CODES.REQUEST_ALREADY_PROCESSED },
      });
    }
    if (outcome === "taken") {
      throw new GraphQLError(
        "The user already belongs to a family; the request was cancelled",
        { extensions: { code: ERROR_CODES.USER_ALREADY_IN_FAMILY } }
      );
    }

    const updatedRequest = await claimed.populate([
      { path: "userId", select: "firstName lastName email" },
      { path: "familyId", select: "name description" },
      { path: "ownerId", select: "firstName lastName email" },
    ]);

    // Send notification email to the user about the response
    try {
      const isApproved = response === "APPROVE";
      const ownerUser = await User.findById(auth.user._id).select(
        "firstName lastName"
      );
      const ownerName = `${ownerUser.firstName} ${ownerUser.lastName}`;

      await sendFamilyJoinResponseEmail(
        joinRequest.userId.email,
        joinRequest.familyId.name,
        isApproved,
        message,
        ownerName
      );
    } catch (emailError) {
      console.warn("Failed to send join response email:", emailError.message);
      // Don't fail the mutation if email fails - the response is still processed
    }

    console.log(
      `Join request ${requestId} ${newStatus.toLowerCase()} by owner ${
        auth.user.email
      }`
    );

    return updatedRequest;
  } catch (error) {
    // Re-throw GraphQL errors
    if (error instanceof GraphQLError) {
      throw error;
    }

    console.error("Error in respondToJoinRequest:", error);
    throw new GraphQLError("Failed to respond to join request", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

// Export wrapped function
const wrappedRespondToJoinRequest = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.FAMILY_JOIN_REQUEST_FAILED,
  defaultErrorMessage: "Failed to respond to join request",
})(respondToJoinRequest);

module.exports = wrappedRespondToJoinRequest;
module.exports.respondToJoinRequestResolver = respondToJoinRequest;
