const { GraphQLError } = require("graphql");
const { TelegramLinkError, toGraphQLError } = require("../errors");

describe("TelegramLinkError", () => {
  it("maps to a GraphQLError with the original code", () => {
    const error = new TelegramLinkError("TELEGRAM_LINK_INVALID", "Invalid", {
      httpStatus: 404,
      consumeToken: true,
    });
    const gqlError = toGraphQLError(error);

    expect(gqlError).toBeInstanceOf(GraphQLError);
    expect(gqlError.message).toBe("Invalid");
    expect(gqlError.extensions.code).toBe("TELEGRAM_LINK_INVALID");
    expect(error.httpStatus).toBe(404);
    expect(error.consumeToken).toBe(true);
  });

  it("returns non-telegram errors unchanged", () => {
    const error = new Error("boom");
    expect(toGraphQLError(error)).toBe(error);
  });
});
