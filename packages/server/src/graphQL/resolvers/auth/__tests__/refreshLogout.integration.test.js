const mongoose = require("mongoose");
const { User } = require("../../../../database/schemas");
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const { getTokenTTL } = require("../../../../auth/jwtUtils");
const login = require("../login");
const refreshToken = require("../refreshToken");
const logout = require("../logout");

// In-memory stand-in for the Redis blacklist; token TTL logic stays the real one.
jest.mock("../../../../auth/redisClient", () => {
  const blacklist = new Set();
  return {
    __blacklist: blacklist,
    blacklistToken: jest.fn(async (token) => {
      blacklist.add(token);
      return true;
    }),
    isTokenBlacklisted: jest.fn(async (token) => blacklist.has(token)),
  };
});
const redis = require("../../../../auth/redisClient");

const PASSWORD = "Str0ng!Passw0rd";

async function authFor(accessToken) {
  const request = {
    headers: {
      get: (name) =>
        name.toLowerCase() === "authorization" ? `Bearer ${accessToken}` : null,
    },
  };
  const ctx = await enhanceContextWithAuth({ request }, {});
  return ctx;
}

describe("login -> refreshToken -> logout with real tokens", () => {
  let user;

  beforeEach(async () => {
    redis.__blacklist.clear();
    jest.clearAllMocks();
    await User.deleteMany({});
    user = await User.create({
      firstName: "Ann",
      lastName: "Test",
      email: `ann.${new mongoose.Types.ObjectId()}@example.com`,
      password: PASSWORD,
      isActive: true,
      isEmailVerified: true,
    });
  });

  const doLogin = () =>
    login(null, { input: { email: user.email, password: PASSWORD } }, {}, {});

  it("refreshToken returns a new pair whose access token authenticates", async () => {
    const first = await doLogin();

    const refreshed = await refreshToken(
      null,
      { token: first.refreshToken },
      {},
      {}
    );

    expect(refreshed.accessToken).toEqual(expect.any(String));
    expect(refreshed.refreshToken).toEqual(expect.any(String));
    expect(refreshed.user.id).toBe(String(user._id));

    const ctx = await authFor(refreshed.accessToken);
    expect(ctx.auth.isAuthenticated).toBe(true);
    expect(ctx.auth.user.id).toBe(String(user._id));
  });

  it("refuses to reuse a refresh token that was already rotated", async () => {
    const first = await doLogin();
    await refreshToken(null, { token: first.refreshToken }, {}, {});

    await expect(
      refreshToken(null, { token: first.refreshToken }, {}, {})
    ).rejects.toThrow(/revoked/i);
  });

  it("logout makes the access token unauthenticated and kills the refresh token", async () => {
    const first = await doLogin();
    const ctx = await authFor(first.accessToken);
    expect(ctx.auth.isAuthenticated).toBe(true);

    const result = await logout(
      null,
      { refreshToken: first.refreshToken },
      ctx,
      {}
    );
    expect(result).toBe(true);

    const after = await authFor(first.accessToken);
    expect(after.auth.isAuthenticated).toBe(false);

    await expect(
      refreshToken(null, { token: first.refreshToken }, {}, {})
    ).rejects.toThrow(/revoked/i);
  });

  it("logout ignores a refresh token that belongs to another user", async () => {
    const other = await User.create({
      firstName: "Bob",
      lastName: "Test",
      email: `bob.${new mongoose.Types.ObjectId()}@example.com`,
      password: PASSWORD,
      isActive: true,
      isEmailVerified: true,
    });
    const mine = await doLogin();
    const theirs = await login(
      null,
      { input: { email: other.email, password: PASSWORD } },
      {},
      {}
    );
    const ctx = await authFor(mine.accessToken);

    await logout(null, { refreshToken: theirs.refreshToken }, ctx, {});

    expect(redis.__blacklist.has(theirs.refreshToken)).toBe(false);
    expect(getTokenTTL(theirs.refreshToken)).toBeGreaterThan(0);
  });

  it("refreshToken rejects a garbage token", async () => {
    await expect(
      refreshToken(null, { token: "not-a-jwt" }, {}, {})
    ).rejects.toThrow(/Invalid or expired refresh token/);
  });

  it("refreshToken rejects an access token presented as a refresh token", async () => {
    const first = await doLogin();
    await expect(
      refreshToken(null, { token: first.accessToken }, {}, {})
    ).rejects.toThrow(/Invalid or expired refresh token/);
  });
});
