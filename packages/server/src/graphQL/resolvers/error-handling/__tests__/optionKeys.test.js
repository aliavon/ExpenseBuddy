const withErrorHandling = require("../withErrorHandling");
const withErrorHandlingCurried = require("../withErrorHandlingCurried");

const info = { parentType: "Mutation", fieldName: "probe" };
const boom = async () => {
  throw new Error(
    "E11000 duplicate key error collection: server.users index: email_1"
  );
};
const fail = (wrapped) => wrapped(null, {}, {}, info).catch((e) => e);

describe("withErrorHandling option keys", () => {
  const original = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = original;
  });

  it.each([
    [
      "defaultErrorCode/defaultErrorMessage",
      { defaultErrorCode: "PROBE_FAILED", defaultErrorMessage: "Probe failed" },
    ],
    [
      "errorCode/errorMessage",
      { errorCode: "PROBE_FAILED", errorMessage: "Probe failed" },
    ],
  ])("returns the configured code and message with %s", async (_n, options) => {
    const error = await fail(withErrorHandling(boom, options));

    expect(error.extensions.code).toBe("PROBE_FAILED");
    expect(error.message).toBe("Probe failed");
  });

  it("works through the curried form with either key set", async () => {
    const error = await fail(
      withErrorHandlingCurried({
        errorCode: "PROBE_FAILED",
        errorMessage: "Probe failed",
      })(boom)
    );

    expect(error.extensions.code).toBe("PROBE_FAILED");
  });

  it("prefers the default* keys when both are given", async () => {
    const error = await fail(
      withErrorHandling(boom, {
        defaultErrorCode: "NEW",
        errorCode: "OLD",
        defaultErrorMessage: "new",
        errorMessage: "old",
      })
    );

    expect(error.extensions.code).toBe("NEW");
    expect(error.message).toBe("new");
  });

  it("includes detailedMessage outside production", async () => {
    process.env.NODE_ENV = "development";

    const error = await fail(
      withErrorHandling(boom, { errorCode: "X", errorMessage: "x" })
    );

    expect(error.extensions.detailedMessage).toContain("E11000");
  });

  it("never includes detailedMessage in production", async () => {
    process.env.NODE_ENV = "production";

    const error = await fail(
      withErrorHandling(boom, { errorCode: "X", errorMessage: "x" })
    );

    expect(error.extensions).not.toHaveProperty("detailedMessage");
    expect(JSON.stringify(error.toJSON())).not.toContain("E11000");
  });
});
