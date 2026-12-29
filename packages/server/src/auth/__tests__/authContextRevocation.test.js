const mongoose = require("mongoose");
const { User } = require("../../database/schemas");
const { generateAccessToken } = require("../jwtUtils");

jest.mock("../redisClient", () => {
  class RedisUnavailableError extends Error {}
  return {
    RedisUnavailableError,
    isTokenBlacklisted: jest.fn(),
  };
});
jest.mock("../authConfig", () => {
  const actual = jest.requireActual("../authConfig");
  return { ...actual, revocationFailMode: "closed" };
});

const redis = require("../redisClient");
const authConfig = require("../authConfig");
const { enhanceContextWithAuth } = require("../authContext");

const requestWith = (token) => ({
  headers: {
    get: (name) =>
      name.toLowerCase() === "authorization" ? `Bearer ${token}` : null,
  },
});

describe("auth context when the revocation list is unreachable", () => {
  let token;
  let warn;
  let error;

  beforeEach(async () => {
    jest.clearAllMocks();
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    error = jest.spyOn(console, "error").mockImplementation(() => {});
    await User.deleteMany({});
    const user = await User.create({
      firstName: "Ann",
      lastName: "Test",
      email: `ann.${new mongoose.Types.ObjectId()}@example.com`,
      password: "Str0ng!Passw0rd",
      isActive: true,
    });
    token = generateAccessToken({ userId: String(user._id) });
  });

  afterEach(() => {
    warn.mockRestore();
    error.mockRestore();
    authConfig.revocationFailMode = "closed";
  });

  const run = async () =>
    (await enhanceContextWithAuth({ request: requestWith(token) }, {})).auth;

  it("rejects an otherwise valid token when the fail mode is closed", async () => {
    authConfig.revocationFailMode = "closed";
    redis.isTokenBlacklisted.mockRejectedValue(
      new redis.RedisUnavailableError("down")
    );

    const auth = await run();

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.error).toMatch(/revocation check unavailable/i);
  });

  it("accepts it and logs a warning when the fail mode is open", async () => {
    authConfig.revocationFailMode = "open";
    redis.isTokenBlacklisted.mockRejectedValue(
      new redis.RedisUnavailableError("down")
    );

    const auth = await run();

    expect(auth.isAuthenticated).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("continuing without blacklist check"),
      "down"
    );
  });

  it("answers 'revoked' for a blacklisted token in either mode", async () => {
    for (const mode of ["closed", "open"]) {
      authConfig.revocationFailMode = mode;
      redis.isTokenBlacklisted.mockResolvedValue(true);

      const auth = await run();

      expect(auth.isAuthenticated).toBe(false);
      expect(auth.error).toBe("Token has been revoked");
    }
  });

  it("verifies the signature before it asks Redis", async () => {
    redis.isTokenBlacklisted.mockResolvedValue(false);
    token = "not.a.jwt";

    const auth = await run();

    expect(auth.isAuthenticated).toBe(false);
    expect(redis.isTokenBlacklisted).not.toHaveBeenCalled();
  });
});
