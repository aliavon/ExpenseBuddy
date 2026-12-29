const { GraphQLError } = require("graphql");

class TelegramLinkError extends Error {
  constructor(
    code,
    message,
    { httpStatus = 400, consumeToken = false, retryAfterSeconds = null } = {}
  ) {
    super(message);
    this.name = "TelegramLinkError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.consumeToken = consumeToken;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function toGraphQLError(error) {
  if (error instanceof TelegramLinkError) {
    return new GraphQLError(error.message, {
      extensions: { code: error.code },
    });
  }
  return error;
}

module.exports = {
  TelegramLinkError,
  toGraphQLError,
};
