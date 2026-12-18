const mongoose = require("mongoose");
const { enhanceContextWithAuth } = require("../authContext");

jest.mock("../jwtUtils", () => ({
  verifyAccessToken: jest.fn(),
  extractTokenFromHeader: jest.fn(),
}));

jest.mock("../redisClient", () => ({
  isTokenBlacklisted: jest.fn(),
}));

jest.mock("../../database/schemas", () => ({
  User: { findById: jest.fn() },
  Family: { findById: jest.fn() },
}));

const { verifyAccessToken, extractTokenFromHeader } = require("../jwtUtils");
const { isTokenBlacklisted } = require("../redisClient");
const { User, Family } = require("../../database/schemas");

describe("enhanceContextWithAuth user id", () => {
  const userOid = new mongoose.Types.ObjectId();
  const params = { request: { headers: { authorization: "Bearer t" } } };

  beforeEach(() => {
    jest.clearAllMocks();
    extractTokenFromHeader.mockReturnValue("t");
    isTokenBlacklisted.mockResolvedValue(false);
    verifyAccessToken.mockReturnValue({ userId: userOid.toString() });
    Family.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });
  });

  it("exposes id as the string form of _id on a lean user", async () => {
    // a lean document carries _id only, never the `id` virtual
    const lean = { _id: userOid, email: "a@b.c", isActive: true };
    User.findById.mockReturnValue({ lean: jest.fn().mockResolvedValue(lean) });

    const { auth } = await enhanceContextWithAuth(params, {});

    expect(auth.isAuthenticated).toBe(true);
    expect(auth.user.id).toBe(userOid.toString());
    expect(auth.user.id).toBe(auth.user._id.toString());
    expect(auth.user._id).toBe(userOid);
  });

  it("builds a stable ObjectId from auth.user.id", async () => {
    const lean = { _id: userOid, isActive: true };
    User.findById.mockReturnValue({ lean: jest.fn().mockResolvedValue(lean) });

    const { auth } = await enhanceContextWithAuth(params, {});

    expect(new mongoose.Types.ObjectId(auth.user.id).equals(userOid)).toBe(
      true
    );
  });

  it("leaves user null when unauthenticated", async () => {
    const { auth } = await enhanceContextWithAuth(
      { request: { headers: {} } },
      {}
    );
    expect(auth.user).toBeNull();
  });
});
