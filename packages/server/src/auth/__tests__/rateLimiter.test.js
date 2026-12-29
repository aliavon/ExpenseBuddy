jest.unmock("../rateLimiter");

const redisClient = require("../redisClient");
const { loginResolver } = require("../../graphQL/resolvers/auth/login");
const { registerResolver } = require("../../graphQL/resolvers/auth/register");
const requestPasswordReset = require("../../graphQL/resolvers/auth/requestPasswordReset");
const { User } = require("../../database/schemas");

jest.mock("../emailService", () => ({
  sendVerificationEmail: jest.fn(async () => true),
  sendPasswordResetEmail: jest.fn(async () => true),
}));

// Just enough of a Redis client for the limiter; counters expire when the test says so
function fakeRedis() {
  const store = new Map();
  const ttl = new Map();
  return {
    store,
    incr: async (k) => {
      store.set(k, (store.get(k) || 0) + 1);
      return store.get(k);
    },
    expire: async (k, s, mode) => {
      if (mode === "NX" && ttl.has(k)) return 0;
      ttl.set(k, s);
      return 1;
    },
    get: async (k) => (store.has(k) ? String(store.get(k)) : null),
    ttl: async (k) => ttl.get(k) ?? -1,
    del: async (k) => {
      ttl.delete(k);
      return store.delete(k) ? 1 : 0;
    },
    endWindow: () => {
      store.clear();
      ttl.clear();
    },
  };
}

const PASSWORD = "Str0ng!Passw0rd";
const login = (email, password, address) =>
  loginResolver(
    null,
    { input: { email, password } },
    { clientAddress: address }
  );
const rejected = async (promise) =>
  promise.then(
    () => null,
    (e) => e
  );

describe("rate limiting", () => {
  let redis;
  const saved = { ...process.env };

  beforeEach(async () => {
    redis = fakeRedis();
    jest.spyOn(redisClient, "getReadyClient").mockResolvedValue(redis);
    process.env.RATE_LIMIT_LOGIN_PER_ADDRESS = "3";
    process.env.RATE_LIMIT_LOGIN_PER_EMAIL = "5";
    process.env.RATE_LIMIT_REGISTER_PER_ADDRESS = "2";
    process.env.RATE_LIMIT_REGISTER_PER_EMAIL = "2";
    process.env.RATE_LIMIT_RESET_PER_ADDRESS = "2";
    process.env.RATE_LIMIT_RESET_PER_EMAIL = "2";
    await User.deleteMany({});
    await User.create([
      {
        firstName: "A",
        lastName: "A",
        email: "a@example.com",
        password: PASSWORD,
        isEmailVerified: true,
      },
      {
        firstName: "B",
        lastName: "B",
        email: "b@example.com",
        password: PASSWORD,
        isEmailVerified: true,
      },
    ]);
  });
  afterEach(() => {
    process.env = { ...saved };
    jest.restoreAllMocks();
  });

  describe("login", () => {
    it("rejects the next attempt after the configured failures from one address", async () => {
      for (let i = 0; i < 3; i++) {
        const error = await rejected(
          login("a@example.com", "wrong", "1.1.1.1")
        );
        expect(error.extensions.code).toBe("INVALID_CREDENTIALS");
      }

      const blocked = await rejected(
        login("a@example.com", "wrong", "1.1.1.1")
      );

      expect(blocked.extensions.code).toBe("RATE_LIMITED");
      expect(blocked.extensions.retryAfterSeconds).toBeGreaterThan(0);
    });

    it("refuses even the correct password from a limited address", async () => {
      for (let i = 0; i < 3; i++) {
        await rejected(login("a@example.com", "wrong", "1.1.1.1"));
      }

      const error = await rejected(login("a@example.com", PASSWORD, "1.1.1.1"));

      expect(error.extensions.code).toBe("RATE_LIMITED");
    });

    it("does not affect a successful login from another address and account", async () => {
      for (let i = 0; i < 3; i++) {
        await rejected(login("a@example.com", "wrong", "1.1.1.1"));
      }

      const session = await login("b@example.com", PASSWORD, "2.2.2.2");

      expect(session.accessToken).toBeTruthy();
    });

    it("limits one account across many addresses", async () => {
      for (let i = 0; i < 5; i++) {
        await rejected(login("a@example.com", "wrong", `9.9.9.${i}`));
      }

      const error = await rejected(login("a@example.com", PASSWORD, "8.8.8.8"));

      expect(error.extensions.code).toBe("RATE_LIMITED");
    });

    it("counts unknown emails the same way, so the limit does not reveal accounts", async () => {
      for (let i = 0; i < 3; i++) {
        await rejected(login("nobody@example.com", "wrong", "1.1.1.1"));
      }

      const error = await rejected(
        login("nobody@example.com", "wrong", "1.1.1.1")
      );

      expect(error.extensions.code).toBe("RATE_LIMITED");
    });

    it("a successful login clears the account counter", async () => {
      await rejected(login("a@example.com", "wrong", "1.1.1.1"));
      await login("a@example.com", PASSWORD, "1.1.1.1");

      const keys = [...redis.store.keys()].filter((k) => k.includes(":email:"));
      expect(keys).toEqual([]);
    });

    it("allows attempts again once the window has ended", async () => {
      for (let i = 0; i < 3; i++) {
        await rejected(login("a@example.com", "wrong", "1.1.1.1"));
      }
      redis.endWindow();

      const session = await login("a@example.com", PASSWORD, "1.1.1.1");

      expect(session.accessToken).toBeTruthy();
    });

    it("does not store the email or address in a Redis key", async () => {
      await rejected(login("a@example.com", "wrong", "1.1.1.1"));

      for (const key of redis.store.keys()) {
        expect(key).not.toContain("a@example.com");
        expect(key).not.toContain("1.1.1.1");
      }
    });
  });

  describe("limits come from config", () => {
    it("uses the documented defaults when nothing is set", () => {
      for (const name of Object.keys(process.env)) {
        if (name.startsWith("RATE_LIMIT_")) delete process.env[name];
      }

      expect(require("../../config").getRateLimits()).toEqual({
        windowSeconds: 900,
        login: { perAddress: 10, perEmail: 10 },
        register: { perAddress: 10, perEmail: 3 },
        passwordReset: { perAddress: 10, perEmail: 3 },
        telegramAuth: { perAddress: 10 },
      });
    });
  });

  describe("register and password reset", () => {
    const register = (email, address) =>
      registerResolver(
        null,
        { input: { firstName: "N", lastName: "N", email, password: PASSWORD } },
        { clientAddress: address }
      );

    it("limits registrations per address", async () => {
      await register("n1@example.com", "3.3.3.3");
      await register("n2@example.com", "3.3.3.3");

      const error = await rejected(register("n3@example.com", "3.3.3.3"));

      expect(error.extensions.code).toBe("RATE_LIMITED");
    });

    it("limits registrations per email across addresses", async () => {
      await register("same@example.com", "4.4.4.1");
      await register("same@example.com", "4.4.4.2");

      const error = await rejected(register("same@example.com", "4.4.4.3"));

      expect(error.extensions.code).toBe("RATE_LIMITED");
    });

    it("limits password reset requests per email, whether or not the account exists", async () => {
      const ask = (email, address) =>
        requestPasswordReset(null, { email }, { clientAddress: address });

      for (const email of ["a@example.com", "nobody@example.com"]) {
        await ask(email, "5.5.5.1");
        await ask(email, "5.5.5.2");

        const error = await rejected(ask(email, "5.5.5.3"));

        expect(error.extensions.code).toBe("RATE_LIMITED");
      }
    });
  });

  describe("when Redis is unavailable", () => {
    it("does not block logins", async () => {
      redisClient.getReadyClient.mockRejectedValue(new Error("down"));
      jest.spyOn(console, "warn").mockImplementation(() => {});

      const session = await login("a@example.com", PASSWORD, "1.1.1.1");

      expect(session.accessToken).toBeTruthy();
    });
  });
});
