const { GraphQLError } = require("graphql");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");
const { unlinkTelegram } = require("../../../telegram/linkService");
const {
  TelegramLinkError,
  toGraphQLError,
} = require("../../../telegram/errors");

async function unlinkTelegramResolver(parent, args, context) {
  const { auth } = context;

  if (!auth || !auth.isAuthenticated || !auth.user) {
    throw new GraphQLError("Authentication required", {
      extensions: { code: ERROR_CODES.UNAUTHENTICATED },
    });
  }

  try {
    return await unlinkTelegram(auth.user);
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

const wrappedUnlinkTelegram = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.UNLINK_TELEGRAM_FAILED,
  defaultErrorMessage: "Failed to unlink Telegram",
})(unlinkTelegramResolver);

module.exports = wrappedUnlinkTelegram;
module.exports.unlinkTelegramResolver = unlinkTelegramResolver;
