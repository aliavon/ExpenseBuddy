const ERROR_CODES = require("../../constants/errorCodes");
const { authorizeInternalRequest, safeEqual } = require("../internalAuth");

describe("internalAuth", () => {
  const secret = "s".repeat(32);

  beforeEach(() => {
    process.env.TELEGRAM_BOT_SECRET = secret;
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_SECRET;
  });

  it("fails closed when secret is not configured", () => {
    delete process.env.TELEGRAM_BOT_SECRET;
    const result = authorizeInternalRequest({
      authorization: `Bearer ${secret}`,
    });
    expect(result).toEqual({
      ok: false,
      httpStatus: 503,
      code: ERROR_CODES.TELEGRAM_NOT_CONFIGURED,
      message: "Telegram linking is not configured",
    });
  });

  it("rejects missing credentials with a generic unauthorized error", () => {
    expect(authorizeInternalRequest({})).toEqual({
      ok: false,
      httpStatus: 401,
      code: ERROR_CODES.UNAUTHORIZED,
      message: "Unauthorized",
    });
  });

  it("rejects a wrong bearer secret", () => {
    const result = authorizeInternalRequest({
      authorization: `Bearer ${"x".repeat(32)}`,
    });
    expect(result.ok).toBe(false);
    expect(result.httpStatus).toBe(401);
    expect(result.code).toBe(ERROR_CODES.UNAUTHORIZED);
  });

  it("accepts a matching bearer secret", () => {
    expect(
      authorizeInternalRequest({ authorization: `Bearer ${secret}` })
    ).toEqual({ ok: true });
  });

  it("accepts X-Telegram-Bot-Secret when bearer is absent", () => {
    expect(
      authorizeInternalRequest({ "x-telegram-bot-secret": secret })
    ).toEqual({ ok: true });
  });

  it("safeEqual returns false for different lengths without throwing", () => {
    expect(safeEqual("abc", "ab")).toBe(false);
    expect(safeEqual("abc", "abc")).toBe(true);
  });
});
