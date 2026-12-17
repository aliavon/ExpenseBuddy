const {
  getLinkTtlSeconds,
  getBotUsername,
  getBotSecret,
  isTelegramLinkingConfigured,
  buildDeepLink,
  tokenKey,
  userLinkKey,
  DEFAULT_TTL_SECONDS,
} = require("../constants");

describe("telegram constants", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    delete process.env.TELEGRAM_BOT_USERNAME;
    delete process.env.TELEGRAM_BOT_SECRET;
    delete process.env.TELEGRAM_LINK_TTL_SECONDS;
    if (originalEnv.TELEGRAM_BOT_USERNAME) {
      process.env.TELEGRAM_BOT_USERNAME = originalEnv.TELEGRAM_BOT_USERNAME;
    }
    if (originalEnv.TELEGRAM_BOT_SECRET) {
      process.env.TELEGRAM_BOT_SECRET = originalEnv.TELEGRAM_BOT_SECRET;
    }
    if (originalEnv.TELEGRAM_LINK_TTL_SECONDS) {
      process.env.TELEGRAM_LINK_TTL_SECONDS =
        originalEnv.TELEGRAM_LINK_TTL_SECONDS;
    }
  });

  describe("getLinkTtlSeconds", () => {
    it("returns default ttl when env is missing", () => {
      delete process.env.TELEGRAM_LINK_TTL_SECONDS;
      expect(getLinkTtlSeconds()).toBe(DEFAULT_TTL_SECONDS);
    });

    it("returns default ttl when env is out of range", () => {
      process.env.TELEGRAM_LINK_TTL_SECONDS = "10";
      expect(getLinkTtlSeconds()).toBe(DEFAULT_TTL_SECONDS);
      process.env.TELEGRAM_LINK_TTL_SECONDS = "99999";
      expect(getLinkTtlSeconds()).toBe(DEFAULT_TTL_SECONDS);
    });

    it("returns configured ttl when valid", () => {
      process.env.TELEGRAM_LINK_TTL_SECONDS = "120";
      expect(getLinkTtlSeconds()).toBe(120);
    });
  });

  describe("getBotUsername", () => {
    it("returns null for missing or invalid usernames", () => {
      delete process.env.TELEGRAM_BOT_USERNAME;
      expect(getBotUsername()).toBeNull();
      process.env.TELEGRAM_BOT_USERNAME = "ab";
      expect(getBotUsername()).toBeNull();
      process.env.TELEGRAM_BOT_USERNAME = "bad-name";
      expect(getBotUsername()).toBeNull();
    });

    it("strips leading @ from a valid username", () => {
      process.env.TELEGRAM_BOT_USERNAME = "@ExpenseBuddyBot";
      expect(getBotUsername()).toBe("ExpenseBuddyBot");
    });
  });

  describe("getBotSecret and configuration", () => {
    it("rejects short secrets", () => {
      process.env.TELEGRAM_BOT_SECRET = "short";
      expect(getBotSecret()).toBeNull();
      expect(isTelegramLinkingConfigured()).toBe(false);
    });

    it("requires both username and secret", () => {
      process.env.TELEGRAM_BOT_USERNAME = "ExpenseBuddyBot";
      process.env.TELEGRAM_BOT_SECRET = "s".repeat(32);
      expect(isTelegramLinkingConfigured()).toBe(true);
    });
  });

  describe("buildDeepLink", () => {
    it("builds a start link for a valid token", () => {
      process.env.TELEGRAM_BOT_USERNAME = "ExpenseBuddyBot";
      expect(buildDeepLink("abc_token-1234567890")).toBe(
        "https://t.me/ExpenseBuddyBot?start=abc_token-1234567890"
      );
    });

    it("returns null for an invalid token", () => {
      process.env.TELEGRAM_BOT_USERNAME = "ExpenseBuddyBot";
      expect(buildDeepLink("has spaces")).toBeNull();
      expect(buildDeepLink("")).toBeNull();
    });
  });

  it("builds redis keys with prefixes", () => {
    expect(tokenKey("abc")).toBe("telegram_link:token:abc");
    expect(userLinkKey("user1")).toBe("telegram_link:user:user1");
  });
});
