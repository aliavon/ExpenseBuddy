const { GraphQLError } = require("graphql");
const { User } = require("../../../database/schemas");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function me(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  const user = await User.findOne({
    _id: auth.user._id,
    isActive: true,
  }).populate("familyId");

  if (!user) {
    throw new GraphQLError("User not found or deactivated", {
      extensions: { code: ERROR_CODES.USER_NOT_FOUND },
    });
  }

  return user;
}

const wrappedMe = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.GET_USER_FAILED,
  defaultErrorMessage: "Failed to get current user",
})(me);

module.exports = wrappedMe;
module.exports.meResolver = me;
