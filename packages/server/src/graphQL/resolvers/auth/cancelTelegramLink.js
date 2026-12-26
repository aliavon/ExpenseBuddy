const { GraphQLError } = require("graphql");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");
const { cancelLinkRequest } = require("../../../telegram/linkService");
const {
  TelegramLinkError,
  toGraphQLError,
} = require("../../../telegram/errors");

async function cancelTelegramLink(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  try {
    return await cancelLinkRequest(auth.user);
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

const wrappedCancelTelegramLink = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.CANCEL_TELEGRAM_LINK_FAILED,
  defaultErrorMessage: "Failed to cancel Telegram linking",
})(cancelTelegramLink);

module.exports = wrappedCancelTelegramLink;
module.exports.cancelTelegramLinkResolver = cancelTelegramLink;
