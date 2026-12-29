const { GraphQLError } = require("graphql");
const { FAMILY_ROLES, joinedAs } = require("../../../auth/familyRole");
const { verifyInvitationToken } = require("../../../auth/jwtUtils");
const { Family, User } = require("../../../database/schemas");
const {
  withValidationCurried,
  acceptFamilyInvitationSchema,
} = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

const INVITABLE_ROLES = [FAMILY_ROLES.ADMIN, FAMILY_ROLES.MEMBER];

const fail = (message, code) =>
  new GraphQLError(message, { extensions: { code } });

function readInvitation(token) {
  let payload;
  try {
    payload = verifyInvitationToken(token);
  } catch (error) {
    // jsonwebtoken words an expired token as "jwt expired"
    if (/expired/i.test(error.message)) {
      throw fail("The invitation has expired", ERROR_CODES.TOKEN_EXPIRED);
    }
    throw fail("The invitation is not valid", ERROR_CODES.INVALID_TOKEN);
  }
  if (
    !payload.inviteeEmail ||
    !payload.familyId ||
    !INVITABLE_ROLES.includes(payload.role)
  ) {
    throw fail("The invitation is not valid", ERROR_CODES.INVALID_TOKEN);
  }
  return payload;
}

/**
 * Accept a family invitation: the token comes from the invitation email, the signed-in user must
 * own the invited address and have no family yet.
 */
async function acceptFamilyInvitation(parent, { token }, context) {
  if (!context.auth || !context.auth.user) {
    throw fail(
      "You must be logged in to accept an invitation",
      ERROR_CODES.UNAUTHENTICATED
    );
  }
  const user = context.auth.user;

  const invitation = readInvitation(token);

  if (
    String(user.email).toLowerCase() !==
    String(invitation.inviteeEmail).toLowerCase()
  ) {
    throw fail(
      "This invitation was sent to a different email address",
      ERROR_CODES.FORBIDDEN
    );
  }

  if (user.familyId) {
    throw fail(
      "You are already a member of a family",
      ERROR_CODES.ALREADY_IN_FAMILY
    );
  }

  const family = await Family.findOne({
    _id: invitation.familyId,
    isActive: true,
  });
  if (!family) {
    throw fail("Family not found", ERROR_CODES.FAMILY_NOT_FOUND);
  }

  // the filter keeps two concurrent acceptances from both succeeding
  const updated = await User.findOneAndUpdate(
    { _id: user._id, familyId: null },
    joinedAs(family._id, invitation.role),
    { new: true }
  );
  if (!updated) {
    throw fail(
      "You are already a member of a family",
      ERROR_CODES.ALREADY_IN_FAMILY
    );
  }

  return family;
}

const wrappedAcceptFamilyInvitation = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
  defaultErrorMessage: "Failed to accept the invitation",
})(withValidationCurried(acceptFamilyInvitationSchema)(acceptFamilyInvitation));

module.exports = wrappedAcceptFamilyInvitation;
module.exports.acceptFamilyInvitationResolver = acceptFamilyInvitation;
