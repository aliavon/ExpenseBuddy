const { GraphQLError } = require("graphql");
const DomainError = require("../DomainError");
const withErrorHandling = require("../../graphQL/resolvers/error-handling/withErrorHandling");
const ERROR_CODES = require("../../constants/errorCodes");

describe("DomainError", () => {
  const info = { parentType: "Mutation", fieldName: "someField" };
  const context = { logger: { error: jest.fn() } };

  it("carries the code and keeps it a plain Error", () => {
    const err = new DomainError(ERROR_CODES.SHOPPING_LIST_ARCHIVED, "archived");
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe(ERROR_CODES.SHOPPING_LIST_ARCHIVED);
    expect(err.message).toBe("archived");
    expect(err.extensions).toBeUndefined();
  });

  it("falls back to the code as the message", () => {
    expect(new DomainError("SOME_CODE").message).toBe("SOME_CODE");
  });

  it("is returned by a wrapped resolver as a GraphQLError with the same code", async () => {
    const resolver = jest
      .fn()
      .mockRejectedValue(
        new DomainError(ERROR_CODES.INVENTORY_UNIT_MISMATCH, "Unit mismatch")
      );
    const wrapped = withErrorHandling(resolver, {
      defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
      defaultErrorMessage: "default",
    });

    const thrown = await wrapped(null, {}, context, info).catch((e) => e);

    expect(thrown).toBeInstanceOf(GraphQLError);
    expect(thrown.message).toBe("Unit mismatch");
    expect(thrown.extensions.code).toBe(ERROR_CODES.INVENTORY_UNIT_MISMATCH);
  });

  it("still maps a plain Error to the default code", async () => {
    const resolver = jest.fn().mockRejectedValue(new Error("boom"));
    const wrapped = withErrorHandling(resolver, {
      defaultErrorCode: "DEFAULT_CODE",
      defaultErrorMessage: "default",
    });

    const thrown = await wrapped(null, {}, context, info).catch((e) => e);

    expect(thrown.extensions.code).toBe("DEFAULT_CODE");
    expect(thrown.extensions.detailedMessage).toBe("boom");
  });
});
