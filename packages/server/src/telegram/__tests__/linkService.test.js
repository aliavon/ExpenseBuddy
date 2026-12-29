const User = require("../../database/schemas/User");
const { getRedisClient } = require("../../auth/redisClient");
const ERROR_CODES = require("../../constants/errorCodes");
const { TelegramLinkError } = require("../errors");
const { tokenKey, userLinkKey } = require("../constants");
const {
  createLinkRequest,
  cancelLinkRequest,
  previewLink,
  confirmLink,
  rejectLink,
  unlinkTelegram,
  displayNameFor,
  normalizeChatId,
  normalizeUsername,
} = require("../linkService");

jest.mock("../../auth/redisClient", () => ({
  getRedisClient: jest.fn(),
}));

jest.mock("../../logger", () => ({
  error: jest.fn(),
  warn: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
}));

function createMemoryRedis() {
  const store = new Map();
  return {
    store,
    async set(key, value, options = {}) {
      const previous = store.has(key) ? store.get(key).value : null;
      store.set(key, { value, ttl: options.EX ?? -1 });
      if (options.GET) {
        return previous;
      }
      return "OK";
    },
    async get(key) {
      return store.has(key) ? store.get(key).value : null;
    },
    async del(key) {
      const existed = store.has(key);
      store.delete(key);
      return existed ? 1 : 0;
    },
    async ttl(key) {
      if (!store.has(key)) {
        return -2;
      }
      return store.get(key).ttl ?? -1;
    },
  };
}

function tokenFromStore(redis, userId) {
  return redis.store.get(userLinkKey(userId.toString())).value;
}

async function createUser(overrides = {}) {
  return User.create({
    firstName: "Анна",
    lastName: "Ковалева",
    email: `anna.${Date.now()}.${Math.random()}@example.com`,
    password: "securePassword123",
    isActive: true,
    ...overrides,
  });
}

describe("linkService", () => {
  let redis;

  beforeEach(() => {
    redis = createMemoryRedis();
    getRedisClient.mockReturnValue(redis);
    process.env.TELEGRAM_BOT_USERNAME = "ExpenseBuddyBot";
    process.env.TELEGRAM_BOT_SECRET = "s".repeat(32);
    process.env.TELEGRAM_LINK_TTL_SECONDS = "600";
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_USERNAME;
    delete process.env.TELEGRAM_BOT_SECRET;
    delete process.env.TELEGRAM_LINK_TTL_SECONDS;
  });

  describe("displayNameFor", () => {
    it("uses first name only and never includes email", () => {
      expect(
        displayNameFor({
          firstName: "Анна",
          lastName: "Ковалева",
          email: "anna@example.com",
        })
      ).toBe("Анна");
      expect(displayNameFor({ email: "anna@example.com" })).toBe(
        "пользователю"
      );
    });
  });

  describe("normalizeChatId and normalizeUsername", () => {
    it("accepts integer chat ids as number or string", () => {
      expect(normalizeChatId(123456)).toBe("123456");
      expect(normalizeChatId("-100123")).toBe("-100123");
    });

    it("rejects invalid chat ids", () => {
      expect(() => normalizeChatId("12.3")).toThrow(TelegramLinkError);
      expect(() => normalizeChatId("")).toThrow(TelegramLinkError);
    });

    it("normalizes optional usernames", () => {
      expect(normalizeUsername("@Anna_K")).toBe("Anna_K");
      expect(normalizeUsername("")).toBeNull();
      expect(normalizeUsername("bad name")).toBeNull();
    });
  });

  describe("createLinkRequest", () => {
    it("stores a pending token without email and returns a deep link", async () => {
      const user = await createUser({ email: "secret.email@example.com" });

      const result = await createLinkRequest(user);

      expect(result.deepLink).toMatch(
        /^https:\/\/t\.me\/ExpenseBuddyBot\?start=[A-Za-z0-9_-]{20,64}$/
      );
      expect(result.expiresAt).toEqual(expect.any(String));

      const token = tokenFromStore(redis, user._id);
      const stored = JSON.parse(redis.store.get(tokenKey(token)).value);
      expect(stored.userId).toBe(user._id.toString());
      expect(stored.displayName).toBe("Анна");
      expect(JSON.stringify(stored)).not.toContain("secret.email@example.com");
      expect(JSON.stringify(stored)).not.toContain("@example.com");
    });

    it("replaces a previous pending token for the same user", async () => {
      const user = await createUser();
      const first = await createLinkRequest(user);
      const firstToken = tokenFromStore(redis, user._id);
      const second = await createLinkRequest(user);
      const secondToken = tokenFromStore(redis, user._id);

      expect(first.deepLink).not.toBe(second.deepLink);
      expect(firstToken).not.toBe(secondToken);
      expect(redis.store.has(tokenKey(firstToken))).toBe(false);
      expect(redis.store.has(tokenKey(secondToken))).toBe(true);
    });

    it("rejects when telegram is already linked", async () => {
      const user = await createUser({
        telegramChatId: "111",
        telegramUsername: "anna",
        telegramLinkedAt: new Date(),
      });

      await expect(createLinkRequest(user)).rejects.toMatchObject({
        code: ERROR_CODES.TELEGRAM_ALREADY_LINKED,
      });
    });

    it("rejects when linking is not configured", async () => {
      delete process.env.TELEGRAM_BOT_USERNAME;
      const user = await createUser();

      await expect(createLinkRequest(user)).rejects.toMatchObject({
        code: ERROR_CODES.TELEGRAM_NOT_CONFIGURED,
      });
    });

    it("rejects deactivated users", async () => {
      const user = await createUser({ isActive: false });

      await expect(createLinkRequest(user)).rejects.toMatchObject({
        code: ERROR_CODES.USER_NOT_FOUND,
      });
    });
  });

  describe("preview, confirm, reject", () => {
    it("previews only the first name", async () => {
      const user = await createUser({
        firstName: "Анна",
        email: "anna.hidden@example.com",
      });
      await createLinkRequest(user);
      const token = tokenFromStore(redis, user._id);

      const preview = await previewLink(token);

      expect(preview.displayName).toBe("Анна");
      expect(preview).not.toHaveProperty("userId");
      expect(preview).not.toHaveProperty("email");
      expect(JSON.stringify(preview)).not.toContain("anna.hidden@example.com");
    });

    it("confirms a link, stores chat id, and consumes the token", async () => {
      const user = await createUser();
      await createLinkRequest(user);
      const token = tokenFromStore(redis, user._id);

      const result = await confirmLink({
        token,
        chatId: 998877,
        username: "anna_k",
      });

      expect(result).toEqual({ linked: true, username: "anna_k" });

      const linked = await User.findById(user._id);
      expect(linked.telegramChatId).toBe("998877");
      expect(linked.telegramUsername).toBe("anna_k");
      expect(linked.telegramLinkedAt).toBeInstanceOf(Date);
      expect(redis.store.has(tokenKey(token))).toBe(false);
      expect(redis.store.has(userLinkKey(user._id.toString()))).toBe(false);
    });

    it("is idempotent when the same chat is confirmed twice after a successful link", async () => {
      const user = await createUser({
        telegramChatId: "42",
        telegramUsername: "old_name",
        telegramLinkedAt: new Date(),
      });
      redis.store.set(tokenKey("already_linked_token_value1"), {
        value: JSON.stringify({
          userId: user._id.toString(),
          displayName: "Анна",
        }),
        ttl: 600,
      });

      const result = await confirmLink({
        token: "already_linked_token_value1",
        chatId: "42",
        username: "new_name",
      });

      expect(result.linked).toBe(true);
      const updated = await User.findById(user._id);
      expect(updated.telegramChatId).toBe("42");
      expect(updated.telegramUsername).toBe("new_name");
    });

    it("does not allow a chat id already linked to another user and consumes the token", async () => {
      await createUser({
        telegramChatId: "555",
        email: "other@example.com",
      });
      const user = await createUser();
      await createLinkRequest(user);
      const token = tokenFromStore(redis, user._id);

      await expect(
        confirmLink({ token, chatId: "555", username: "someone" })
      ).rejects.toMatchObject({
        code: ERROR_CODES.TELEGRAM_CHAT_ALREADY_LINKED,
      });

      const unchanged = await User.findById(user._id);
      expect(unchanged.telegramChatId).toBeUndefined();
      expect(redis.store.has(tokenKey(token))).toBe(false);
    });

    it("rejects an invalid token without leaking existence details beyond invalid", async () => {
      await expect(previewLink("not-a-valid-token!!!")).rejects.toMatchObject({
        code: ERROR_CODES.TELEGRAM_LINK_INVALID,
      });
      await expect(
        previewLink("missing_but_well_formed_tok")
      ).rejects.toMatchObject({
        code: ERROR_CODES.TELEGRAM_LINK_INVALID,
      });
    });

    it("rejects a pending link and consumes the token", async () => {
      const user = await createUser();
      await createLinkRequest(user);
      const token = tokenFromStore(redis, user._id);

      await expect(rejectLink(token)).resolves.toEqual({ rejected: true });
      expect(redis.store.has(tokenKey(token))).toBe(false);

      const unchanged = await User.findById(user._id);
      expect(unchanged.telegramChatId).toBeUndefined();
    });
  });

  describe("cancel and unlink", () => {
    it("cancels a pending request", async () => {
      const user = await createUser();
      await createLinkRequest(user);
      const token = tokenFromStore(redis, user._id);

      await expect(cancelLinkRequest(user)).resolves.toBe(true);
      expect(redis.store.has(tokenKey(token))).toBe(false);
    });

    it("unlinks telegram and unsets fields so another user can reuse the chat id", async () => {
      const user = await createUser({
        telegramChatId: "777",
        telegramUsername: "anna",
        telegramLinkedAt: new Date(),
      });

      const updated = await unlinkTelegram(user);
      expect(updated.telegramChatId).toBeUndefined();

      const other = await createUser({ email: "other.user@example.com" });
      await createLinkRequest(other);
      const token = tokenFromStore(redis, other._id);
      await confirmLink({ token, chatId: "777", username: "other_u" });

      const relinked = await User.findById(other._id);
      expect(relinked.telegramChatId).toBe("777");
    });

    it("unlink is idempotent when nothing is linked", async () => {
      const user = await createUser();
      const result = await unlinkTelegram(user);
      expect(result._id.toString()).toBe(user._id.toString());
    });
  });
});
