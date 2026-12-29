const { GraphQLError } = require("graphql");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");
const { createLinkRequest } = require("../../../telegram/linkService");
const {
  TelegramLinkError,
  toGraphQLError,
} = require("../../../telegram/errors");

async function requestTelegramLink(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  try {
    return await createLinkRequest(auth.user);
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }
    if (error instanceof TelegramLinkError) {
      throw toGraphQLError(error);
    }
    throw error;
  }
}

const wrappedRequestTelegramLink = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.REQUEST_TELEGRAM_LINK_FAILED,
  defaultErrorMessage: "Failed to start Telegram linking",
})(requestTelegramLink);

module.exports = wrappedRequestTelegramLink;
module.exports.requestTelegramLinkResolver = requestTelegramLink;
