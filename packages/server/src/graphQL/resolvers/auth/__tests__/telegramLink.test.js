const { GraphQLError } = require("graphql");
const { requestTelegramLinkResolver } = require("../requestTelegramLink");
const { cancelTelegramLinkResolver } = require("../cancelTelegramLink");
const { unlinkTelegramResolver } = require("../unlinkTelegram");
const ERROR_CODES = require("../../../../constants/errorCodes");
const {
  createLinkRequest,
  cancelLinkRequest,
  unlinkTelegram,
} = require("../../../../telegram/linkService");
const { TelegramLinkError } = require("../../../../telegram/errors");

jest.mock("../../../../telegram/linkService", () => ({
  createLinkRequest: jest.fn(),
  cancelLinkRequest: jest.fn(),
  unlinkTelegram: jest.fn(),
}));

function authContext(user = { _id: "user123", firstName: "Anna" }) {
  return {
    auth: {
      isAuthenticated: true,
      user,
    },
  };
}

describe("telegram auth resolvers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("requestTelegramLink", () => {
    it("requires authentication", async () => {
      await expect(
        requestTelegramLinkResolver(
          null,
          {},
          { auth: { isAuthenticated: false } }
        )
      ).rejects.toMatchObject({
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
      expect(createLinkRequest).not.toHaveBeenCalled();
    });

    it("returns a deep link from the service", async () => {
      createLinkRequest.mockResolvedValue({
        deepLink: "https://t.me/ExpenseBuddyBot?start=token",
        expiresAt: "2026-08-19T12:00:00.000Z",
      });

      const result = await requestTelegramLinkResolver(null, {}, authContext());

      expect(createLinkRequest).toHaveBeenCalledWith({
        _id: "user123",
        firstName: "Anna",
      });
      expect(result.deepLink).toContain("t.me/ExpenseBuddyBot");
    });

    it("maps TelegramLinkError to GraphQLError", async () => {
      createLinkRequest.mockRejectedValue(
        new TelegramLinkError(
          ERROR_CODES.TELEGRAM_ALREADY_LINKED,
          "Telegram is already linked. Unlink it first to connect a different account.",
          { httpStatus: 409 }
        )
      );

      await expect(
        requestTelegramLinkResolver(null, {}, authContext())
      ).rejects.toBeInstanceOf(GraphQLError);

      try {
        await requestTelegramLinkResolver(null, {}, authContext());
      } catch (error) {
        expect(error.extensions.code).toBe(ERROR_CODES.TELEGRAM_ALREADY_LINKED);
        expect(error.message).not.toMatch(/@/);
      }
    });
  });

  describe("cancelTelegramLink", () => {
    it("requires authentication", async () => {
      await expect(
        cancelTelegramLinkResolver(null, {}, { auth: null })
      ).rejects.toMatchObject({
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    });

    it("cancels a pending link", async () => {
      cancelLinkRequest.mockResolvedValue(true);
      await expect(
        cancelTelegramLinkResolver(null, {}, authContext())
      ).resolves.toBe(true);
    });
  });

  describe("unlinkTelegram", () => {
    it("requires authentication", async () => {
      await expect(unlinkTelegramResolver(null, {}, {})).rejects.toMatchObject({
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    });

    it("returns the unlinked user", async () => {
      const user = { _id: "user123", telegramChatId: undefined };
      unlinkTelegram.mockResolvedValue(user);

      await expect(
        unlinkTelegramResolver(null, {}, authContext())
      ).resolves.toBe(user);
    });
  });
});
