const { GraphQLError } = require("graphql");
const { Family } = require("../../../database/schemas");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function myFamily(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  const family = await Family.findOne({
    _id: auth.user.familyId,
    isActive: true,
  })
    .populate("ownerId")
    .populate("currency");

  if (!family) {
    throw new GraphQLError("Family not found", {
      extensions: { code: ERROR_CODES.FAMILY_NOT_FOUND },
    });
  }

  return family;
}

const wrappedMyFamily = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.GET_FAMILY_FAILED,
  defaultErrorMessage: "Failed to get family information",
})(myFamily);

module.exports = wrappedMyFamily;
module.exports.myFamilyResolver = myFamily;
